import io
import os
import unittest
from unittest.mock import patch

import store


class Memory:
    def __init__(self):
        self.data = {"flowers":{}, "orders":{}}

    def rows(self, name):
        return list(self.data[name].values())

    def create(self, name, row):
        if row["Id"] in self.data[name]:
            return False
        self.data[name][row["Id"]] = row
        return True

    def update(self, name, row):
        self.data[name][row["Id"]].update(row)


with patch.dict(os.environ, SECRET_KEY="x"*32, ADMIN_PASSWORD="test"), patch.object(store,"Store",Memory):
    import app


class ShopTests(unittest.TestCase):
    def setUp(self):
        app.app.testing = True
        app.app.jinja_env.undefined = __import__("jinja2").StrictUndefined
        app.db = Memory()
        store.seed(app.db)
        self.client = app.app.test_client()
        self.client.get("/")

    def post(self, url="/", **data):
        with self.client.session_transaction() as s:
            data["csrf"] = s["csrf"]
        return self.client.post(url, data=data)

    def test_pages(self):
        self.post(op="like", id=1)
        for v in ("", "search", "likes", "menu", "delivery", "product", "cart", "checkout"):
            self.assertEqual(self.client.get("/?view="+v+"&id=1").status_code, 200)
        self.assertEqual(self.client.get("/admin").status_code, 200)
        self.assertEqual(self.client.post("/").status_code, 403)
        self.assertEqual(self.post(op="save").status_code, 401)
        with self.client.get("/assets/0.webp") as response:
            self.assertEqual(response.status_code, 200)

    def test_purchase(self):
        self.post(op="add", id=1)
        self.client.get("/?view=cart")
        self.client.get("/?view=checkout")
        with self.client.session_transaction() as s:
            data = dict(token=s["token"], op="order", method=app.methods[0], slot=app.slots[0],
                        day=store.today(), phone="87000000000")
        app.db.data["flowers"][1]["Price"] += 1
        self.assertEqual(self.post(**data).location, "/?view=cart")
        self.client.get("/?view=checkout")
        self.assertTrue(self.post(**data).location.startswith("https://wa.me/"))
        self.post(**data)
        self.assertEqual(len(app.db.rows("orders")), 1)
        self.post("/admin?handler=Login", password="test")
        for url in ("/admin","/?view=manage","/?view=edit","/?view=edit&id=1"):
            self.assertEqual(self.client.get(url).status_code, 200)
        self.post("/admin?handler=Update", orderId=data["token"], status="ready", paid="true")
        self.assertEqual(app.db.rows("orders")[0]["PaidDay"], store.today())
        self.client.get("/admin?payment=paid")
        raw = self.post("/admin?handler=Backup").data
        app.db.data["orders"].clear()
        self.post("/admin?handler=Restore", backup=(io.BytesIO(raw),"orders.afb"))
        self.assertEqual(store.restore(app.db,raw,"test"), 0)
        self.assertEqual(app.db.rows("orders")[0]["Phone"], "77000000000")
        self.post("/admin?handler=Update", orderId=data["token"], status="cancelled", paid="true")
        self.assertIsNone(app.db.rows("orders")[0]["PaidDay"])


