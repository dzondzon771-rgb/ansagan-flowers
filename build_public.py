"""Export only storefront markup and active product data for Firebase Hosting."""
import json
import os
import re
import secrets
import shutil
from pathlib import Path

os.environ.setdefault("SECRET_KEY", secrets.token_hex(32))
os.environ.setdefault("ADMIN_PASSWORD", secrets.token_hex(32))
from app import app, db

dest = Path("public")
dest.mkdir(exist_ok=True)
shutil.copytree("static/assets", dest/"assets", dirs_exist_ok=True)
for source in ("static/style.css", "shop.js", "admin.html", "admin.js", "static/admin.css"):
    shutil.copy(source, dest)
products = {str(f["Id"]):f for f in db.rows("flowers") if f["Active"]}
assert products and all(set(f)=={"Id","Name","Category","Details","Price","Image","Active"} for f in products.values())
client = app.test_client()


def page(view):
    response = client.get("/?view="+view)
    assert response.status_code == 200
    return response.get_data(as_text=True)


def section(view):
    return page(view).split("<main>")[1].split('<section class="info"')[0]


html = page("")
search = section("search")
form = re.search('<form method="get".*?</form>',search,re.S)[0]
html = html.replace('<div class="grid"', '<template id="searchForm">'+form+'</template><div class="grid"')
html = html.replace('href="/admin"','href="/admin.html"')
with client.session_transaction() as session:
    session["cart"] = {next(iter(products)):1}
parts = []
for view in ("menu","delivery","cart","checkout","product&id="+next(iter(products))):
    markup = section(view)
    if view == "cart":
        markup = re.sub('<div class="line">.*?(?=<div class="row total">)','<div id="lines"></div>',markup,flags=re.S)
    if view.startswith("product"):
        markup = markup.replace('href="/#item-'+next(iter(products))+'"','id="backToItem" href="/#catalog"')
    parts.append('<template id="'+view.split("&")[0]+'">'+markup+'</template>')
html = html.replace('</body>',"".join(parts)+'<script src="/shop.js"></script></body>')
html = re.sub('<input type="hidden" name="(csrf|token|back)"[^>]*>',"",html)
html = html.replace('method="post"', 'method="post" action="/"')
card = re.search('<article class="card".*?</article>',html,re.S)[0]
card = re.sub(r'<article .*?>','<article class="card">',card)
card = re.sub(r'<h4>.*?</h4><p>.*?</p>', '<h4><a href="/"></a></h4><p></p>',card,flags=re.S)
card = re.sub(r'<strong>.*?</strong>', '<strong></strong>',card)
card = re.sub(r'<img .*?>','<img loading="lazy" alt="">',card)
html = re.sub(r'<article class="card".*?</article>', '',html,flags=re.S)
html = html.replace('<div class="grid" id="grid">','<template id="pattern">'+card+'</template><div class="grid" id="grid">')
html = re.sub(r'<span id="found">.*?</span>', '<span id="found">…</span>',html)
(dest/"index.html").write_text(html,"utf8")
print("Exported",len(products))

