import {initializeApp} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {getAuth, signInWithEmailAndPassword, signOut, setPersistence, inMemoryPersistence} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {getFirestore, collection, doc, onSnapshot, updateDoc, setDoc} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const $=s=>document.querySelector(s);
const config=await (await fetch("/__/firebase/init.json")).json();
const app=initializeApp(config), auth=getAuth(app), db=getFirestore(app);
await setPersistence(auth,inMemoryPersistence);
const stages={new:"Жаңа",accepted:"Қабылданды",ready:"Дайын",completed:"Берілді",cancelled:"Бас тартылды"};
const money=n=>n.toLocaleString("kk-KZ")+" ₸";
const today=()=>new Date(Date.now()+18000000).toISOString().slice(0,10);
const esc=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
function notice(msg="") {
  $("#notice").hidden=!msg;
  $("#notice").textContent=msg;
}
let orders=[], products=[], stage="", timer;
function lock() { signOut(auth).finally(()=>location.reload()); }
$("#logout").onclick=lock;
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
function resetTimer(){
  clearTimeout(timer);
  timer=setTimeout(lock,30*60*1000);
}
$("#login button").disabled=false;
$("#login").onsubmit=async e=>{
  e.preventDefault();
  $("#login button").disabled=true;
  notice();
  try {
    await signInWithEmailAndPassword(auth,"shop-manager@"+config.projectId+".web.app",$("#password").value);
    $("#password").value="";
    const denied=()=>{notice("Кіруге рұқсат жоқ. Қайта кіріңіз.");setTimeout(lock,2500)};
    onSnapshot(collection(db,"orders"),snap=>{
      orders=snap.docs.map(d=>d.data()).sort((a,b)=>b.Created.localeCompare(a.Created));
      $("#entry").hidden=true;
      $("#logout").hidden=$("#panel").hidden=false;
      render();
    },denied);
    onSnapshot(collection(db,"flowers"),snap=>{
      products=snap.docs.map(d=>d.data()).sort((a,b)=>a.Id-b.Id);
      catalogue();
    },denied);
    resetTimer();
    for(const event of ["keydown","pointerdown"]) document.addEventListener(event,resetTimer);
  } catch(err) {
    notice(err.code==="auth/configuration-not-found" || err.code==="auth/operation-not-allowed" ? "Firebase Authentication әлі қосылған жоқ." : err.code==="auth/too-many-requests"?"Әрекет тым көп. Кейінірек қайталаңыз.":"Кіру мүмкін болмады. Құпиясөзді тексеріңіз.");
    $("#login button").disabled=false;
  }
};
$("#switch").onclick=()=>{
  const show=$("#catalogue").hidden;
  $("#catalogue").hidden=!show;
  $("#orders").hidden=show;
  $("#title").textContent=show?"Каталог":"Тапсырыстар";
  $("#switch").textContent=show?"Тапсырыстар":"Каталог";
  notice();
};
function render(){
  const day=today(), paid=orders.filter(o=>o.PaidDay===day);
  const total=paid.reduce((s,o)=>s+o.Total,0);
  $(".stats").innerHTML=[["Бүгінгі түсім",money(total)],["Жаңа тапсырыстар",orders.filter(o=>o.Status==="new").length],
    ["Бүгін беру керек",orders.filter(o=>o.Day===day&&!["completed","cancelled"].includes(o.Status)).length],
    ["Орташа чек",money(Math.round(total/(paid.length||1)))]].map(([label,v],i)=>'<div class="'+(i?"":"cash")+'"><span>'+label+'</span><strong>'+v+'</strong></div>').join("");
  $(".tabs").innerHTML=Object.entries({"":"Барлығы",...stages}).map(([k,v])=>'<a href="#" data-stage="'+k+'" class="'+(k===stage?"active":"")+'">'+v+'</a>').join("");
  const f=Object.fromEntries(new FormData($(".filters")));
  const rows=orders.filter(o=>(!stage||stage===o.Status)&&(!f.day||o.Day===f.day)&&(!f.method||o.Method===f.method)
    &&(!f.payment||(f.payment==="paid"?o.PaidDay:!o.PaidDay&&o.Status!=="cancelled"))
    &&[o.Code,o.Customer,o.Phone,...o.Items.map(i=>i.Flower.Name)].join(" ").toLowerCase().includes(f.q.trim().replace(/^№/,"").toLowerCase()));
  $(".summary").textContent=rows.length+" тапсырыс";
  $("#rows").replaceChildren();
  if(!rows.length) $("#rows").innerHTML='<section class="empty"><h2>Тапсырыс жоқ</h2></section>';
  for(const o of rows){
    const el=document.createElement("details");
    el.className="order";
    const first=o.Items[0].Flower;
    el.innerHTML=`<summary><div class="who"><b>№${esc(o.Code)}</b><small>${esc(o.Created)}</small></div>
    <div class="bouquet"><img src="/assets/${Number(first.Image)}.webp" alt=""><div><b>${esc(first.Name)}</b><small>${esc(o.Customer)}</small></div></div>
    <div class="when">${esc(o.Method)}<small>${esc(o.Day)} · ${esc(o.Slot)}</small></div>
    <div class="cost"><b>${money(o.Total)}</b><small>${o.PaidDay?"Төленді":"Төленбеді"}</small></div>
    <span class="badge ${esc(o.Status)}">${esc(stages[o.Status])}</span></summary>
    <div class="inside"><section><h2>Тапсырыс құрамы</h2>${o.Items.map(i=>'<p>'+esc(i.Flower.Name)+' × '+Number(i.Count)+' · '+money(i.Sum)+'</p>').join("")}</section>
    <section><h2>Клиент</h2><p>${esc(o.Customer)}</p>${/^7[0-9]{10}$/.test(o.Phone)?'<a href="https://wa.me/'+o.Phone+'">WhatsApp +'+o.Phone+'</a>':'Телефон көрсетілмеген'}</section>
    <form><label>Мәртебе<select name="status">${Object.entries(stages).map(([k,v])=>'<option value="'+k+'" '+(k===o.Status?"selected":"")+'>'+v+'</option>').join("")}</select></label>
    <label class="check"><input type="checkbox" name="paid" ${o.PaidDay?"checked":""}> Төленді</label><button>Сақтау</button></form></div>`;
    el.querySelector("form").onsubmit=e=>{
      e.preventDefault();
      const form=e.target.elements, Status=form.status.value;
      persist(e.target,()=>updateDoc(doc(db,"orders",o.Id),{Status,PaidDay:form.paid.checked&&Status!=="cancelled"?o.PaidDay||today():null}));
    };
    $("#rows").append(el);
  }
}
async function persist(form,write) {
  form.querySelector("button").disabled=true;
  try {await write();notice("Өзгерістер сақталды.");}
  catch {notice("Сақтау мүмкін болмады. Қайта жүктеп көріңіз.");}
  finally {form.querySelector("button").disabled=false;}
}
$(".tabs").onclick=e=>{e.preventDefault();if(e.target.tagName==="A"){stage=e.target.dataset.stage;render()}};
$(".filters").oninput=render;
$(".filters").onsubmit=e=>e.preventDefault();
$(".filters").onreset=()=>{stage="";setTimeout(render)};
function catalogue(){
  $(".products").replaceChildren();
  const fresh={Id:Math.max(0,...products.map(f=>f.Id))+1,Name:"",Details:"",Price:"",Category:"",Image:0,Active:true};
  for(const p of [fresh,...products]){
    const el=document.createElement("form");
    el.innerHTML=`<h2>${p===fresh?"Жаңа гүл шоғы":"№"+p.Id}</h2><img src="/assets/${Number(p.Image)}.webp" alt="">
      <label>Сурет<select name="Image">${Array.from({length:36},(_,i)=>'<option value="'+i+'" '+(p.Image===i?"selected":"")+'>'+(i+1)+'</option>').join("")}</select></label>
      <label>Атауы<input name="Name" maxlength="80" value="${esc(p.Name)}" required></label>
      <label>Құрамы<input name="Details" maxlength="80" value="${esc(p.Details)}" required></label>
      <label>Санат<input name="Category" maxlength="80" value="${esc(p.Category)}" required></label>
      <label>Бағасы, ₸<input type="number" name="Price" min="1" max="1000000" value="${Number(p.Price)||""}" required></label>
      <label class="check"><input type="checkbox" name="Active" ${p.Active?"checked":""}> Сатылымда</label><button>Сақтау</button>`;
    el.elements.Image.onchange=()=>el.querySelector("img").src="/assets/"+el.elements.Image.value+".webp";
    el.onsubmit=e=>{
      e.preventDefault();
      const f=Object.fromEntries(new FormData(el));
      const data={...f,Id:p.Id,Active:el.elements.Active.checked,Image:Number(f.Image),Price:Number(f.Price)};
      persist(el,()=>setDoc(doc(db,"flowers",String(p.Id)),data));
    };
    $(".products").append(el);
  }
}
