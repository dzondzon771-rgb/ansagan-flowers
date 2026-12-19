"use strict";
const $ = selector => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const view = params.get("view") || "";
const money = n => n.toLocaleString("ru-RU")+" ₸";
const date = days => new Date(Date.now()+18000000+days*86400000).toISOString().slice(0,19).replace("T"," ");
const cart = JSON.parse(localStorage.getItem("cart") || "{}");
const likes = new Set(JSON.parse(localStorage.getItem("likes") || "[]"));
let products, items, total;
const copy = id => document.getElementById(id).content.cloneNode(true);
const save = () => localStorage.setItem("cart", JSON.stringify(cart));

function hearts() {
  document.querySelectorAll('button[value="like"]').forEach(b => {
    b.classList.toggle("liked",likes.has(b.form.elements.id.value));
  });
  const icon = $('a[href*="view=likes"]');
  icon.querySelector("b")?.remove();
  if(likes.size) icon.appendChild(document.createElement("b")).textContent = likes.size;
}

function catalogue() {
  if(view) $(".hero").remove();
  if(view==="search") {
    $("#grid").before(copy("searchForm"));
    for(const field of $(".searchForm").elements) {
      if(field.name && params.has(field.name)) field.value=params.get(field.name);
    }
  }
  if(view==="likes") $(".heading h2").textContent="Таңдаулылар";
  const cat=params.get("category") || "Барлығы";
  const q=(params.get("q")||"").toLowerCase().trim();
  for(const a of document.querySelectorAll("#filters a")) {
    a.classList.toggle("active",view!=="likes" && new URL(a.href).searchParams.get("category")===cat);
  }
  const sort=params.get("sort");
  const list=[];
  for(const card of document.querySelectorAll(".card")) {
    const id=card.id.slice(5), f=products[id];
    if(!f || (view==="likes" && !likes.has(id)) ||
       !(cat==="Барлығы" || cat===f.Category || (cat==="Қорап пен себет" && [8,27,28,29].includes(f.Image))) ||
       f.Price<Number(params.get("min")||0) || f.Price>Number(params.get("max")||1000000) ||
       ![f.Name,f.Details,f.Category].join(" ").toLowerCase().includes(q)) card.remove();
    else list.push({card,f});
  }
  if(sort) list.sort((a,b)=>sort==="name"?a.f.Name.localeCompare(b.f.Name,"kk"):
      (sort==="down"?-1:1)*(a.f.Price-b.f.Price));
  for(const {card} of list) $("#grid").append(card);
  $("#found").textContent=list.length;
  if(!list.length) $("#grid").textContent="Гүл табылмады.";
}

function render() {
  items=Object.keys(cart).filter(k=>products[k]).map(k=>({
    Flower:products[k],Count:cart[k],Sum:products[k].Price*cart[k]
  }));
  total=items.reduce((s,i)=>s+i.Sum,0);
  $('a[href*="view=cart"] b').textContent=items.reduce((s,i)=>s+i.Count,0);
  if(!["cart","checkout","delivery","menu","product"].includes(view)) catalogue();
  else {
    $(".hero")?.remove();
    $("#catalog")?.remove();
    $(".sheet")?.remove();
    $("main").prepend(copy(view));
    if(view==="product") {
      const f=products[params.get("id")];
      if(!f || !f.Name) return location.replace("/#catalog");
      $(".head h3").textContent=f.Name;
      $(".product img").src="/assets/"+f.Image+".webp";
      $(".product img").alt=f.Name;
      $(".desc .muted").textContent=f.Category+" · №"+f.Id;
      $(".desc h3").textContent=money(f.Price);
      $(".desc div p").textContent=f.Details;
      $(".desc input").value=f.Id;
      $("#backToItem").href="/#item-"+f.Id;
    }
    if(view==="cart" || view==="checkout") {
      $(".total strong").textContent=money(total);
      if(!items.length) $("#body").innerHTML='<p>Себетіңіз бос.</p><a href="/#catalog">Таңдауды жалғастыру</a>';
      else if(view==="checkout") {
        const day=$('[name="day"]');
        day.min=day.value=date(0).slice(0,10);
        day.max=date(90).slice(0,10);
      } else for(const {Flower:f,Count:n,Sum} of items) {
        const el=document.createElement("div");
        el.className="line";
        el.innerHTML='<img alt=""><div><strong></strong><form class="qty" method="post"><input type="hidden" name="id"><button value="minus">−</button><span></span><button value="add">+</button><button value="remove">Өшіру</button></form></div><strong></strong>';
        el.querySelector("img").src="/assets/"+f.Image+".webp";
        el.querySelector("input").value=f.Id;
        el.querySelector("span").textContent=n;
        el.querySelector("strong").textContent=f.Name;
        el.lastChild.textContent=money(Sum);
        el.querySelector('[value="add"]').disabled=n>=99;
        $("#lines").append(el);
      }
    }
  }
  hearts();
}

function encode(v) {
  if(v===null) return {nullValue:null};
  if(Array.isArray(v)) return {arrayValue:{values:v.map(encode)}};
  if(typeof v==="object") return {mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};
  if(typeof v==="number") return {integerValue:String(v)};
  return typeof v==="boolean"?{booleanValue:v}:{stringValue:v};
}

async function checkout(form,button) {
  const data=Object.fromEntries(new FormData(form));
  let phone=data.phone.replace(/[^0-9]/g,"");
  if(phone.length===10) phone="7"+phone;
  if(data.phone && !/^[78][0-9]{10}$/.test(phone)) return alert("Телефон нөмірін тексеріңіз.");
  if(phone) phone="7"+phone.slice(1);
  const id=sessionStorage.orderId ||= crypto.randomUUID().replaceAll("-","");
  const order={Id:id,Code:id.slice(0,8).toUpperCase(),Items:items,Total:total,Status:"new",PaidDay:null,
    Method:data.method,Day:data.day,Slot:data.slot,Customer:data.customer.trim(),Phone:phone,Created:date(0)};
  button.disabled=true;
  let msg;
  try {
    const url="https://firestore.googleapis.com/v1/projects/ansagan-flowers-771-9f32/databases/(default)/documents/orders?documentId="+id;
    const res=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(encode(order).mapValue)});
    if(!res.ok) throw Error("order");
    msg=["Сәлеметсіз бе! Тапсырыс №"+order.Code,...items.map(i=>i.Flower.Name+" × "+i.Count+" — "+money(i.Sum)),
      order.Customer, "Барлығы: "+money(total), [data.method,data.day,data.slot].join(" · "),
      data.wish?"Ашықхатқа: "+data.wish:"","Тапсырысты растай аласыз ба?"].filter(Boolean).join("\n");
    localStorage.removeItem("cart");
    sessionStorage.removeItem("orderId");

  } catch {
    button.disabled=false;
    alert("Тапсырысты сақтау мүмкін болмады. Бетті жаңартыңыз немесе WhatsApp арқылы флористке жазыңыз.");
    return;
  }
  const link=document.createElement("a");
  link.className="primary";
  link.href="https://wa.me/77088458107?text="+encodeURIComponent(msg);
  link.textContent="WhatsApp-та хабарламаны ашу";
  const note=document.createElement("p");
  note.textContent="№"+order.Code+" тапсырысы сақталды. WhatsApp ашылмаса, төмендегі сілтемені басыңыз.";
  form.replaceChildren(note,link);
  location.assign(link.href);
}

document.addEventListener("submit",e=>{
  if(e.target.getAttribute("method")?.toLowerCase()!=="post") return;
  e.preventDefault();
  if(!products) return;
  const button=e.submitter || e.target.querySelector("button");
  if(!button || button.disabled) return;
  const op=button.value;
  if(op==="order") return checkout(e.target,button);
  const id=e.target.elements.id.value;
  if(op==="like") {
    if(likes.has(id)) likes.delete(id); else likes.add(id);
    localStorage.setItem("likes",JSON.stringify([...likes]));
    hearts();
    if(view==="likes") catalogue();
    return;
  }
  if(op==="add" && !cart[id] && Object.keys(cart).length>=8) return alert("Бір тапсырыста 8 түрлі гүл шоғына дейін қосуға болады.");
  cart[id]=Math.min(99,(cart[id]||0)+(op==="add"?1:-1));
  if(op==="remove" || cart[id]<1) delete cart[id];
  sessionStorage.removeItem("orderId");
  save();
  if(view==="cart") render(); else location.assign("/?view=cart");
});
window.addEventListener("pageshow",e=>{if(e.persisted) location.reload()});
async function loadProducts() {
  const url="https://firestore.googleapis.com/v1/projects/ansagan-flowers-771-9f32/databases/(default)/documents:runQuery";
  const query={structuredQuery:{from:[{collectionId:"flowers"}],where:{fieldFilter:{field:{fieldPath:"Active"},op:"EQUAL",value:{booleanValue:true}}}}};
  const res=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(query)});
  if(!res.ok) throw Error("catalogue");
  const data={};
  for(const row of await res.json()){
    if(!row.document) continue;
    const f=Object.fromEntries(Object.entries(row.document.fields).map(([k,v])=>[k,v.integerValue!==undefined?Number(v.integerValue):Object.values(v)[0]]));
    data[f.Id]=f;
  }
  const grid=$("#grid"), pattern=grid.querySelector(".card") || $("#pattern").content.querySelector(".card");
  const rank=[0,9,1,2,28,16,25,3,4,32,23,29];
  const priority=f=>rank.includes(f.Image)?rank.indexOf(f.Image):100+f.Image;
  const rows=Object.values(data).sort((a,b)=>priority(a)-priority(b));
  grid.replaceChildren();
  for(const f of rows){
    const card=pattern.cloneNode(true);
    card.id="item-"+f.Id;
    for(const a of card.querySelectorAll("a")) a.href="/?view=product&id="+f.Id;
    for(const input of card.querySelectorAll('input[name="id"]')) input.value=f.Id;
    card.querySelector("img").src="/assets/"+f.Image+".webp";
    card.querySelector("img").alt=f.Name;
    card.querySelector("h4 a").textContent=f.Name;
    card.querySelector("p").textContent=f.Details;
    card.querySelector("strong").textContent=money(f.Price);
    card.querySelector(".tag")?.remove();
    if([9,28,25,29,31,32].includes(f.Image)) card.insertAdjacentHTML("beforeend",'<span class="tag">Жаңа</span>');
    grid.append(card);
  }
  const select=$("#searchForm").content.querySelector("select");
  for(const cat of new Set(rows.map(f=>f.Category))) if(!Array.from(select.options).some(o=>o.value===cat)) select.add(new Option(cat,cat));
  return data;
}
loadProducts().then(data=>{

  products=data;
  for(const id in cart) if(!products[id]) delete cart[id];
  save();
  render();
  if(location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}).catch(()=>alert("Каталогты жүктеу мүмкін болмады. Бетті жаңартыңыз."));

