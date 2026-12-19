import hashlib
from contextlib import closing
import json
import os
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from google.api_core.exceptions import AlreadyExists

samples = json.loads(Path(__file__).with_name("catalog.json").read_text("utf-8"))
stages = dict(new="Жаңа", accepted="Қабылданды", ready="Дайын",
              completed="Берілді", cancelled="Бас тартылды")


def now():
    return datetime.now(timezone(timedelta(hours=5)))


def today():
    return now().date().isoformat()


def normalize(order):
    UUID(order["Id"])
    if order["Status"] not in stages or not order["Items"]:
        raise ValueError()
    order["Code"] = order["Id"][:8].upper()
    for i in order["Items"]:
        i["Sum"] = i["Count"] * i["Flower"]["Price"]
    order["Total"] = sum(i["Sum"] for i in order["Items"])
    order.setdefault("Customer", "")
    order.setdefault("Phone", "")
    return order


def cipher(password, salt):
    return AESGCM(hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 160000, 32))


def backup(orders, password):
    header = secrets.token_bytes(28)
    return header + cipher(password, header[:16]).encrypt(
        header[16:], json.dumps(orders, ensure_ascii=False).encode(), None)


def restore(db, data, password):
    raw = cipher(password, data[:16]).decrypt(data[16:28], data[28:], None)
    orders = [normalize(o) for o in json.loads(raw)]
    return sum(db.create("orders", o) for o in orders)


class Store:
    def __init__(self):
        import firebase_admin
        from firebase_admin import firestore
        project = os.environ["FIREBASE_PROJECT_ID"]
        app = firebase_admin.initialize_app(options={"projectId": project})
        self.client = firestore.client(app)

    def rows(self, name):
        return [doc.to_dict() for doc in self.client.collection(name).stream()]

    def ref(self, name, key):
        return self.client.collection(name).document(str(key))

    def create(self, name, row):
        try:
            self.ref(name, row["Id"]).create(row)
            return True
        except AlreadyExists:
            return False

    def update(self, name, row):
        self.ref(name, row["Id"]).update(row)


def seed(db):
    return sum(db.create("flowers", dict(p, Active=True)) for p in samples)


def migrate(db, path):
    with closing(sqlite3.connect(Path(path).resolve().as_uri() + "?mode=ro", uri=True)) as con:
        con.row_factory = sqlite3.Row
        def records(table):
            for row in con.execute("SELECT * FROM " + table):
                yield {k[0].upper()+k[1:]: row[k] for k in row.keys()}
        flowers = list(records("flowers"))
        orders = [normalize(dict(o, Items=json.loads(o["Items"]))) for o in records("orders")]
        return (sum(db.create("flowers", dict(f, Active=bool(f["Active"]))) for f in flowers),
                sum(db.create("orders", o) for o in orders))


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--sqlite")
    args = parser.parse_args()
    print(migrate(Store(), args.sqlite) if args.sqlite else seed(Store()))

