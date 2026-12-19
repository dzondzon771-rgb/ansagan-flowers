import hashlib
import json
import os
import re
import secrets
from datetime import timedelta
from urllib.parse import quote, urlencode
from uuid import uuid4

from cryptography.exceptions import InvalidTag
from flask import Flask, Response, abort, redirect, render_template, request, session

from store import Store, backup, normalize, now, restore, samples, stages, today

app = Flask(__name__, static_url_path="")
app.config.update(SECRET_KEY=os.environ["SECRET_KEY"], MAX_CONTENT_LENGTH=26_000_000,
                  SESSION_COOKIE_SAMESITE="Lax", SESSION_COOKIE_SECURE=os.getenv("HTTPS") == "1",
                  PERMANENT_SESSION_LIFETIME=timedelta(hours=8))
password = os.environ["ADMIN_PASSWORD"]
if not password or len(app.secret_key) < 32:
    raise RuntimeError("ADMIN_PASSWORD және SECRET_KEY (кемінде 32 таңба) орнатыңыз")
db = Store()
methods = ["Жеткізу", "Өзім алып кетемін"]
slots = ["Келісу бойынша", "Таңертең", "Түсте", "Кешке"]
categories = ["Барлығы", "Раушандар", "Пиондар", "Қызғалдақтар", "Гортензиялар",
              "Аралас гүлдер", "Қорап пен себет"]
featured = [0, 9, 1, 2, 28, 16, 25, 3, 4, 32, 23, 29]


def money(n):
    return f"{n:,.2f}".rstrip("0").rstrip(".").replace(",", " ").replace(".", ",") + " ₸"


app.jinja_env.globals.update(Price=money, Money=money, Methods=methods, Slots=slots,
                             escape_url=quote, Categories=categories, Samples=samples)


@app.before_request
def protect():
    if request.endpoint == "static":
        return
    session.setdefault("csrf", secrets.token_hex(24))
    if request.method == "POST" and request.form.get("csrf") != session["csrf"]:
        abort(403)


@app.after_request
def headers(response):
    if request.endpoint != "static":
        response.headers["Cache-Control"] = "no-store"
    return response


def field(key):
    return request.form.get(key, "").strip()


def fail(message, path):
    session["error"] = message
    return redirect(path)


def save(products, key):
    if not session.get("admin"):
        abort(401)
    if key and key not in products:
        abort(404)
    price = request.form.get("price", type=int)
    image = request.form.get("image", type=int)
    values = {k.title(): field(k) for k in ("name", "category", "details")}
    if (not price or not 1 <= price <= 1000000 or image not in {s["Image"] for s in samples}
            or not all(1 <= len(v) <= 80 for v in values.values())):
        return fail("Гүл туралы мәліметтерді тексеріңіз.", f"/?view=edit&id={key}")
    row = dict(values, Id=key or max(products, default=0)+1, Image=image,
               Price=price, Active=field("active") == "1")
    if key:
        db.update("flowers", row)
    elif not db.create("flowers", row):
        abort(409)
    return redirect("/?view=manage")


def checkout(cart, digest):
    token = field("token")
    if not cart or token != session.get("token") or digest != session.get("quote"):
        return fail("Себет өзгерді. Қайта тексеріңіз.", "/?view=cart")
    method, day, slot = map(field, ("method", "day", "slot"))
    name, phone, wish = map(field, ("customer", "phone", "wish"))
    if (method not in methods or slot not in slots or len(wish) > 180 or len(name) > 60
            or not name.isprintable() or not re.fullmatch("[+0-9 ()-]{0,30}", phone)
            or day not in {(now().date()+timedelta(days=i)).isoformat() for i in range(91)}):
        return fail("Мәліметтерді тексеріңіз.", "/?view=checkout")
    if phone:
        phone = re.sub("[^0-9]", "", phone)
        if len(phone) == 10:
            phone = "7"+phone
        if not re.fullmatch("[78][0-9]{10}", phone):
            return fail("Нөмірді +7 700 000 00 00 түрінде енгізіңіз.", "/?view=checkout")
        phone = "7"+phone[1:]
    order = normalize(dict(Id=token, Items=cart, Method=method, Day=day, Slot=slot,
                           Customer=name, Phone=phone, PaidDay=None, Status="new",
                           Created=now().strftime("%Y-%m-%d %H:%M:%S")))
    if not db.create("orders", order):
        return fail("Бұл өтінім сақталған.", "/?view=cart")
    for k in ("cart", "token", "quote"):
        session.pop(k, None)
    lines = ["Сәлеметсіз бе! Гүлге тапсырыс бергім келеді.", "Тапсырыс №"+order["Code"]]
    lines.extend(f"{i['Flower']['Name']} × {i['Count']} — {i['Sum']} ₸" for i in cart)
    if name:
        lines.append("Атым: "+name)
    lines.extend([f"Барлығы: {order['Total']} ₸", f"{method} · {day} · {slot}"])
    if wish:
        lines.append("Ашықхатқа: "+wish)
    lines.append("Тапсырысты растай аласыз ба?")
    return redirect("https://wa.me/77088458107?text="+quote("\n".join(lines)))


@app.route("/", methods=["GET", "POST"])
def index():
    args = request.args
    view = args.get("view", "")
    admin = session.get("admin", False)
    if view == "admin" or (view in ("manage", "edit") and not admin):
        return redirect("/admin")
    products = {p["Id"]: p for p in sorted(db.rows("flowers"), key=lambda p:p["Id"])}
    active = {k:p for k,p in products.items() if p["Active"]}
    catalog = products if admin and view in ("manage", "edit") else active
    key = (request.form if request.method == "POST" else args).get("id", 0, type=int)
    likes = set(session.get("likes", []))
    counts = session.get("cart", {})
    cart = [dict(Flower=p, Count=counts[str(k)], Sum=p["Price"]*counts[str(k)])
            for k,p in active.items() if str(k) in counts]
    digest = hashlib.sha256(json.dumps(cart, sort_keys=True).encode()).hexdigest()
    if request.method == "POST":
        op = field("op")
        if op == "save":
            return save(products, key)
        if op == "order":
            return checkout(cart, digest)
        if op == "like" and key in active:
            session["likes"] = list(likes ^ {key})
            back = field("back")
            return redirect(back if back.startswith(("/?", "/#")) else "/#catalog")
        if op not in ("add", "minus", "remove") or key not in active:
            abort(400)
        k = str(key)
        n = counts.get(k, 0) + (1 if op == "add" else -1)
        if n <= 0 or op == "remove":
            counts.pop(k, None)
        else:
            counts[k] = min(n, 99)
        session["cart"] = counts
        session.pop("token", None)
        return redirect("/?view=cart")
    if view == "checkout":
        session.setdefault("token", uuid4().hex)
        session["quote"] = digest
    q, cat, sort = args.get("q", "").strip(), args.get("category", categories[0]), args.get("sort","")
    low, high = args.get("min", 0, int), args.get("max", 1000000, int)
    results = [p for p in active.values() if low <= p["Price"] <= high
               and (view != "likes" or p["Id"] in likes)
               and (cat in (categories[0], p["Category"]) or
                    cat == categories[-1] and p["Image"] in (8,27,28,29))
               and q.casefold() in " ".join(p[k] for k in ("Name","Details","Category")).casefold()]
    def rank(p):
        image = p["Image"]
        return featured.index(image) if image in featured else 100+image
    results.sort(key={"up":lambda p:p["Price"], "down":lambda p:-p["Price"],
                      "name":lambda p:p["Name"].casefold()}.get(sort, rank))
    flower = catalog.get(key)
    titles = dict(manage="Каталогты басқару", edit="Гүл шоғы", cart="Себет",
                  checkout="Тапсырысты рәсімдеу", menu="Мәзір", delivery="Жеткізу және төлем",
                  product=flower["Name"] if flower else "Гүл табылмады")
    return render_template("Index.html", view=view, Screen=view, Admin=admin, flower=flower,
        title=titles.get(view,"Гүлдер каталогы"), Catalog=list(catalog.values()), Results=results,
        p=flower or dict(Id=0, Name="", Details="", Category="", Price=1, Image=0, Active=True),
        Cart=cart, count=sum(i["Count"] for i in cart), subtotal=sum(i["Sum"] for i in cart),
        Q=q, Category=cat, Sort=sort, Low=args.get("min",""), High=args.get("max",""), Likes=likes,
        AllCategories=list(dict.fromkeys(categories+[p["Category"] for p in active.values()])),
        ReturnPath=request.full_path.rstrip("?"), Today=today(), Token=session.get("token",""),
        LastDay=(now().date()+timedelta(days=90)).isoformat(), error=session.pop("error",""),
        csrf=session["csrf"])


def admin_post():
    action = request.args.get("handler")
    if action == "Login":
        if secrets.compare_digest(request.form.get("password","").encode(), password.encode()):
            session.clear()
            session["admin"] = True
            session.permanent = True
        else:
            session["alert"] = "Құпиясөз қате. Қайта енгізіңіз."
    elif not session.get("admin"):
        abort(401)
    elif action == "Logout":
        session.clear()
    elif action == "Backup":
        return Response(backup(db.rows("orders"), password), mimetype="application/octet-stream",
                        headers={"Content-Disposition": f"attachment; filename=orders-{today()}.afb"})
    elif action == "Restore":
        try:
            n = restore(db, request.files["backup"].read(), password)
            session["notice"] = f"Қалпына келтірілген тапсырыстар саны — {n}."
        except (InvalidTag, ValueError, TypeError, KeyError, AttributeError):
            session["alert"] = "Көшірмені оқу мүмкін болмады."
    elif action == "Update":
        status = field("status")
        order = next((o for o in db.rows("orders") if o["Id"] == field("orderId")), None)
        if not order or status not in stages:
            abort(400)
        paid = field("paid") == "true" and status != "cancelled"
        db.update("orders", dict(Id=order["Id"], Status=status,
                                 PaidDay=(order["PaidDay"] or today()) if paid else None))
        session["notice"] = "Тапсырыс жаңартылды."
        if field("back").startswith("/admin?"):
            return redirect(field("back"))
    else:
        abort(400)
    return redirect("/admin")


@app.route("/admin", methods=["GET", "POST"])
def dashboard():
    if request.method == "POST":
        return admin_post()
    context = dict(Authorized=session.get("admin", False), alert=session.pop("alert",""),
                   notice=session.pop("notice",""), csrf=session["csrf"])
    if not context["Authorized"]:
        return render_template("Admin.html", **context)
    orders = sorted(db.rows("orders"), key=lambda o:o["Created"], reverse=True)
    filters = {k:request.args.get(k,"").strip() for k in ("stage","day","q","method","payment")}
    def link(stage, page=1):
        return "/admin?"+urlencode(dict(filters, stage=stage, p=page))

    def matches(o):
        if any(filters[k] and filters[k]!=o[v] for k,v in
               (("stage","Status"),("day","Day"),("method","Method"))):
            return False
        if filters["payment"] == "paid" and not o["PaidDay"]:
            return False
        if filters["payment"] == "unpaid" and (o["PaidDay"] or o["Status"]=="cancelled"):
            return False
        q = filters["q"].lstrip("№").casefold()
        return any(q in text.casefold() for text in
                   [o["Code"],o["Customer"]]+[i["Flower"]["Name"] for i in o["Items"]])

    found = list(filter(matches, orders))
    pages = max(1,(len(found)+19)//20)
    page = max(1,min(request.args.get("p",1,int),pages))
    day = today()
    stage_list = [dict(Key=k,Value=v) for k,v in stages.items()]
    return render_template("Admin.html", **context, Orders=orders, today=day, Stages=stages,
        allStages=[dict(Key="", Value="Барлығы")]+stage_list, StageList=stage_list,
        fresh=sum(o["Status"]=="new" for o in orders),
        due=sum(o["Day"]==day and o["Status"] not in ("cancelled","completed") for o in orders),
        paid=[o["Total"] for o in orders if o["PaidDay"]==day],
        Average=lambda a:sum(a)/max(len(a),1), Min=lambda a:min(a,default=0), Max=lambda a:max(a,default=0),
        DateLabel=lambda s:".".join(s.split("-")[::-1]), Link=link, Filter=filters["stage"],
        Method=filters["method"], Payment=filters["payment"], Query=filters["q"], Day=filters["day"],
        Matches=len(found), PageNo=page, Pages=pages, Visible=found[(page-1)*20:page*20])


if __name__ == "__main__":
    app.run(port=5000)
