import json
import sys
from pathlib import Path
from uuid import uuid4, uuid5, NAMESPACE_URL

from store import Store, now, today


def number(label, low=1, high=1000000):
    n = int(input(label+" > "))
    if not low <= n <= high:
        raise ValueError()
    return n


def sale(db, flowers):
    items = []
    while True:
        f = flowers[number("ID", 1, 2**63)]
        items.append(dict(Name=f["Name"], Price=f["Price"], Count=number("Дана саны",1,1000)))
        print("Шоқ құны", sum(i["Price"]*i["Count"] for i in items), "₸")
        action = number("1 — тағы қосу, 2 — сату, 0 — бас тарту",0,2)
        if action == 2:
            db.create("sales", dict(Id=uuid4().hex, Time=now().isoformat(), Items=items))
            print("Сатылым тіркелді.")
        if action != 1:
            return


def report(db):
    totals = []
    for s in db.rows("sales"):
        if s["Time"][:10] == today():
            total = sum(i["Price"]*i["Count"] for i in s["Items"])
            totals.append(total)
            print(s["Time"][11:19], total, "₸", ", ".join(
                f"{i['Name']} × {i['Count']}" for i in s["Items"]))
    print(today(), "Чек саны", len(totals), "Күндік түсім", sum(totals), "₸")
    if totals:
        print("Орташа чек", round(sum(totals)/len(totals),2),
              "Ең аз чек", min(totals), "Ең үлкен чек", max(totals))


def run(db):
    while True:
        print("\nГҮЛ ДҮКЕНІ\n1. Тізім   2. Қосу   3. Өзгерту   4. Өшіру")
        print("5. Іздеу   6. Баға бойынша сүзу   7. Сұрыптау")
        print("8. Гүл шоғы және сатылым   9. Күндік есеп   0. Шығу")
        try:
            op = number("Таңдау",0,9)
            if not op:
                break
            flowers = {f["Id"]:f for f in db.rows("stems") if f.get("Active",True)}
            rows = sorted(flowers.values(), key=lambda f:f["Id"])
            if op in (2,3,4):
                key = int(now().timestamp()*1000000) if op==2 else number("ID",1,2**63)
                if op != 2 and key not in flowers:
                    raise KeyError()
                if op == 4:
                    if number("Өшіру керек пе? 1 — иә, 0 — жоқ",0,1):
                        db.update("stems",dict(Id=key,Active=False))
                    continue
                name = input("Атауы > ").strip()
                if not 1<=len(name)<=80 or any(f["Id"]!=key and f["Name"].casefold()==name.casefold() for f in rows):
                    raise ValueError()
                save = db.create if op==2 else db.update
                save("stems",dict(Id=key,Name=name,Price=number("Бағасы")))
                continue
            if op==5:
                q = input("Атауы > ").strip().casefold()
                rows = [f for f in rows if q in f["Name"].casefold()]
            if op==6:
                lo = number("Ең төмен баға",0)
                hi = number("Ең жоғары баға",lo)
                rows = [f for f in rows if lo<=f["Price"]<=hi]
            if op==7:
                mode = number("1 — атауы, 2 — арзан, 3 — қымбат",1,3)
                rows.sort(key=lambda f:f["Name"].casefold() if mode==1 else f["Price"],reverse=mode==3)
            if op==9:
                report(db)
                continue
            for f in rows:
                print(f["Id"], f["Name"], f["Price"], "₸")
            if op==8:
                sale(db, flowers)
        except (ValueError, KeyError):
            print("Мәліметтерді тексеріңіз.")
        except EOFError:
            break


def load(db, path=None):
    if path:
        data = json.loads(Path(path).read_text("utf-8-sig"))
        for s in data["Sales"]:
            db.create("sales",dict(s,Id=uuid5(NAMESPACE_URL,json.dumps(s,sort_keys=True)).hex))
        for f in data["Flowers"]:
            db.create("stems", f)
    elif not db.rows("stems"):
        for key, (name, price) in enumerate([("Раушан",800),("Қызғалдақ",500),("Лалагүл",1200)],1):
            db.create("stems",dict(Id=key,Name=name,Price=price))


if __name__=="__main__":
    db = Store()
    load(db, *sys.argv[1:])
    run(db)
