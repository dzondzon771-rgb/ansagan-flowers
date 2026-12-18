const el=id=>document.getElementById(id)
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
const money=n=>Math.round(n||0).toLocaleString('ru-RU')+' ₸'
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
const store=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
let list=[],cart=read('basket',{}),fav=read('hearts',[]),category='Барлығы',onlyFav=false,pass='',adminData,orderId=read('pending','')
const panel=el('panel'),body=el('body'),query=el('query')
async function api(path,data){
 const res=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json',...(pass&&path!=='orders'?{'X-Shop-Key':pass}:{})},body:JSON.stringify(data)}:{})
 const result=await res.json()
 if(!res.ok)throw Error(result.error)
 return result
}
function show(title,html){
 el('title').textContent=title
 body.innerHTML=html
 el('error').textContent=''
 if(!panel.open)panel.showModal()
 panel.scrollTop=0
}
const button=(act,text,cl='primary')=>'<button type="button" class="'+cl+'" data-act="'+act+'">'+text+'</button>'
const pic=p=>'<img alt="'+esc(p.name)+'" src="/assets/'+p.image+'.webp">'
const lines=()=>list.filter(p=>cart[p.id]).map(({id,price,name})=>({id,price,name,qty:cart[id]}))
function counts(){
 el('count').textContent=lines().reduce((a,i)=>a+i.qty,0)
 el('favCount').hidden=!fav.length
 el('favCount').textContent=fav.length
}
const featured=[0,9,1,2,28,16,25,3,4,32,23,29]
const group=p=>[8,27,28,29].includes(p.image)?'Қорап пен себет':p.category
const mainCats=['Барлығы','Раушандар','Пиондар','Қызғалдақтар','Гортензиялар','Аралас гүлдер','Қорап пен себет']
const imageNames=['Пион','Қызыл раушан','Ақ қызғалдақ','Күлгін гортензия','Қызғылт қызғалдақ','Ақ раушан','Аралас','Түймедақ','Қораптағы пион','Көк гортензия','Күнбағыс','Лалагүл','Гипсофила','Қызғылт сары қызғалдақ','Ирис','Калла','Гербера','Сары раушан','Эустома','Қалампыр','Қызыл қызғалдақ','Хризантема','Ранункулюс','Альстромерия','Лаванда','Маржан пион','Амариллис','Қораптағы раушан','Себет','Орхидея','Ақ гортензия','Ақ және қызғылт раушан','Дала гүлдері','Фрезия','Ақ пион','Бұталы раушан']
let min='',max='',limit=12,filtered=[],currentId=0,draft={},submitting=false
const match=(p,c)=>c==='Барлығы'||group(p)===c||p.category===c
const today=(days=0)=>new Date(Date.now()+18000000+days*86400000).toISOString().slice(0,10)
function refine(){
 const categories=[...new Set(['Барлығы',...list.map(p=>p.category).sort((a,b)=>a.localeCompare(b,'kk')),'Қорап пен себет'])]
 show('Сүзгі',`<form id="filterForm"><label>Гүл түрі<select name="cat">${categories.map(c=>'<option '+(c===category?'selected':'')+'>'+esc(c)+'</option>').join('')}</select></label>
 <div>Баға аралығы, ₸</div><div class="row"><input aria-label="Ең төмен баға" name="min" type="number" min="0" max="1000000" placeholder="Бастап" value="${min}"><input aria-label="Ең жоғары баға" name="max" type="number" min="0" max="1000000" placeholder="Дейін" value="${max}"></div>
 <div class="ranges">${button('range:1','15 000 ₸ дейін','chip')}${button('range:2','15 000 – 25 000 ₸','chip')}${button('range:3','25 000 ₸ бастап','chip')}</div>
 <button class="primary">Нәтижені көру</button></form>`+button('clearAll','Сүзгіні тазарту',''))
}
function render(){
 counts()
 const sort=el('sorting')
 el('sortLabel').textContent=sort.selectedOptions[0].textContent
 document.querySelector('h2').textContent=onlyFav?'Таңдаулылар':'Гүлдер каталогы'
 el('filters').innerHTML=mainCats.map((c,i)=>button('filter:'+i,c,'chip'+(c===category&&!onlyFav?' active':''))).join('')+button('refine','Басқа түрлер '+icon('down'),'chip extra')
 filtered=list.filter(p=>(!onlyFav||fav.includes(p.id))&&match(p,category)&&p.price>=Number(min)&&(!max||p.price<=Number(max))&&[p.name,p.details,p.category].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()))
 const rank=p=>featured.includes(p.image)?featured.indexOf(p.image):100+p.image
 filtered.sort((a,b)=>sort.value==='name'?a.name.localeCompare(b.name,'kk'):sort.value==='up'?a.price-b.price:sort.value==='down'?b.price-a.price:rank(a)-rank(b))
 el('found').textContent=filtered.length
 const rules=[category!=='Барлығы'?esc(category):'',min?money(min)+' бастап':'',max?money(max)+' дейін':'',query.value.trim()?'«'+esc(query.value.trim())+'»':''].filter(Boolean)
 el('summary').hidden=!rules.length
 el('summary').innerHTML=rules.join(' · ')+' '+button('clearAll','Тазарту','')
 el('grid').innerHTML=filtered.slice(0,limit).map(p=>`<article class="card">
 <a class="photo" href="#flower-${p.id}"><img loading="lazy" alt="${esc(p.name)}" src="/assets/${p.image}.webp"></a>
 ${[9,28,25,29,31,32].includes(p.image)?'<span class="tag">Жаңа</span>':''}
 <button aria-label="Таңдаулыға қосу" aria-pressed="${fav.includes(p.id)}" class="icon like ${fav.includes(p.id)?'liked':''}" data-act="like:${p.id}">${icon('heart')}</button>
 <h4><a href="#flower-${p.id}">${esc(p.name)}</a></h4>
 <p>${esc(p.details)}</p><div class="row"><strong>${money(p.price)}</strong><button class="add" data-act="add:${p.id}">${icon('bag')}<span>Себетке</span></button></div></article>`).join('')||'<div class="wide">'+(onlyFav&&!fav.length?'Таңдаулылар тізімі бос.':'Гүл табылмады.')+' '+button('clearAll','Барлық гүлді көру','')+'</div>'
 el('more').innerHTML=filtered.length>limit?button('more','Тағы көрсету ('+Math.min(12,filtered.length-limit)+')','outline'):''
}
function product(id){
 const p=list.find(p=>p.id===id)
 if(!p)return show('Гүл табылмады',button('browse','Каталогқа оралу'))
 currentId=id
 show(p.name,`<div class="product">${pic(p)}<div class="desc"><p class="muted">${esc(p.category)} · №${p.id}</p><h3>${money(p.price)}</h3><div><strong>Құрамы</strong><p>${esc(p.details)}</p></div>
 <p class="muted">Гүлдің реңкі маусымға қарай өзгеруі мүмкін. Нақты құрамын флористпен келісіңіз.</p>
 <div class="row"><button class="primary" data-act="add:${id}">${icon('bag')}Себетке қосу</button>${button('save:'+id,icon('heart'),'outline save '+(fav.includes(id)?'liked':''))}</div>
 ${button('copy',icon('copy')+'Сілтемені көшіру','copy')}</div></div>`)
 body.querySelector('.save').setAttribute('aria-label','Таңдаулыға қосу')
}
function checkout(){
 const selected=lines()
 if(!selected.length)return basket()
 const opts=(list,key)=>list.map(s=>'<option '+(draft[key]===s?'selected':'')+'>'+s+'</option>').join('')
 show('Тапсырысты рәсімдеу',`<form id="checkout">
 <label>Алу тәсілі<select name="method">${opts(['Жеткізу','Өзім алып кетемін'],'method')}</select></label>
 <label>Алу күні<input type="date" required name="date" min="${today()}" max="${today(90)}" value="${draft.date||today()}"></label>
 <label>Қалаған уақыт<select name="slot">${opts(['Келісу бойынша','Таңертең','Түсте','Кешке'],'slot')}</select></label>
 <label>Ашықхатқа тілек (міндетті емес)<textarea name="wish" maxlength="180" placeholder="Жақын адамыңызға жылы сөз жазыңыз">${esc(draft.wish||'')}</textarea></label>
 <div class="row total"><span>Гүлдердің құны</span><strong>${money(selected.reduce((s,i)=>s+i.qty*i.price,0))}</strong></div>
 <p class="muted">Жеткізу құны мен уақытын флорист растайды. Мекенжайды WhatsApp-та жіберіңіз. Тілек мәтіні дүкеннің дерекқорына сақталмайды.</p>
 <button class="primary">${icon('wa')}WhatsApp-қа өту</button></form>`+button('cart','Себетке оралу',''))
}
async function sendOrder(fields){
 if(submitting)return
 submitting=true
 try{
 const {method,date,slot,wish}=fields
 const signature=JSON.stringify([lines(),method,date,slot])
 if(signature!==read('signature',''))orderId=''
 orderId=orderId||crypto.randomUUID()
 store('signature',signature);store('pending',orderId)
 const data=await api('orders',{id:orderId,items:lines(),method,date,slot})
 const url=new URL(data.url)
 if(wish.trim())url.searchParams.set('text',url.searchParams.get('text')+'\nАшықхатқа: '+wish.trim())
 show('Өтінім №'+orderId.slice(0,8).toUpperCase(),'<p>Өтінім сақталды. Тапсырысты растау үшін WhatsApp-та хабарламаны жіберіңіз.</p><a class="primary" href="'+esc(url.href)+'">'+icon('wa')+'WhatsApp ашу</a>'+button('reset','Жаңа тапсырыс',''))
 location.assign(url.href)
 }finally{submitting=false}
}
async function load(){
 try{list=await api('products');fav=fav.filter(id=>list.some(p=>p.id===id));render();route()}
 catch{el('grid').innerHTML=button('reload','Гүлдерді қайта жүктеу','outline')}
}
function change(id,qty){
 if(qty>99)return
 if(qty>0)cart[id]=qty
 else delete cart[id]
 orderId='';store('pending','');store('basket',cart);counts();basket()
}
function basket(){
 const rows=lines()
 if(!rows.length)return show('Себет','<p>Себетіңіз бос.</p>'+button('browse','Гүл таңдау'))
 show('Себет',rows.map(i=>`<div class="line">${pic(list.find(p=>p.id===i.id))}<div><strong>${esc(i.name)}</strong><div class="qty"><button aria-label="Азайту" data-act="minus:${i.id}">−</button>${i.qty}<button aria-label="Көбейту" data-act="add:${i.id}" ${i.qty===99?'disabled':''}>+</button>${button('remove:'+i.id,'Өшіру','')}</div></div><strong>${money(i.price*i.qty)}</strong></div>`).join('')+
 '<div class="row total">Барлығы<strong>'+money(rows.reduce((a,i)=>a+i.qty*i.price,0))+'</strong></div><p class="muted">Жеткізу ақысы бөлек келісіледі.</p>'+button('order','Тапсырысты рәсімдеу')+button('browse','Таңдауды жалғастыру',''))
}
function jump(){panel.close();location.hash='catalog';el('catalog').scrollIntoView()}
function edit(id){
 const p=adminData.products.find(x=>x.id===id)||{name:'',price:'',category:'',details:'',image:0,active:1}
 show('Гүл шоғы',`<form id="edit"><input type="hidden" name="id" value="${id}">
 ${Object.entries({name:'Атауы',details:'Құрамы',category:'Санаты',price:'Бағасы (₸)'}).map(([k,label])=>`<label>${label}<input name="${k}" value="${esc(p[k])}" required maxlength="80" ${k==='price'?'type="number" min="1" max="1000000"':''}></label>`).join('')}
 <label>Сурет<select name="image">${imageNames.map((n,i)=>'<option value="'+i+'" '+(p.image===i?'selected':'')+'>'+n+'</option>').join('')}</select></label>
 <select name="active" aria-label="Көрінуі"><option value="1">Сатылымда</option><option value="0" ${p.active?'':'selected'}>Каталогтан алып тастау</option></select><button class="primary">Сақтау</button></form>`+button('admin','Артқа',''))
}
async function dashboard(path='admin',data={}){
 if(!pass)return show('Дүкенді басқару','<form id="login"><label>Әкімші құпиясөзі<input type="password" name="key" required autocomplete="current-password"></label><button class="primary">Кіру</button></form>')
 adminData=await api(path,data)
 const {orders,stats:s,products}=adminData
 show('Дүкенді басқару',`<strong>Бүгінгі түсім · ${money(s.revenue)}</strong><p class="muted">Төленгені: ${s.n} · Орташа: ${money(s.avg)}<br>Ең азы: ${money(s.low)} · Ең көбі: ${money(s.high)}<br>Астана уақыты бойынша</p>
 <div class="row">${button('manage','Каталог','outline')}${button('admin','Жаңарту','')}${button('logout','Шығу','')}</div><strong>Соңғы өтінімдер</strong><input id="lookup" type="search" placeholder="Өтінім нөмірін іздеу" aria-label="Өтінім іздеу">
 ${orders.map(o=>`<div class="order" data-code="${o.id.slice(0,8)}"><strong>№${o.id.slice(0,8).toUpperCase()} · ${money(o.total)}</strong>
 <small>${new Date(o.created).toLocaleString('kk-KZ',{timeZone:'Asia/Almaty'})}</small>${JSON.parse(o.items).map(i=>esc(i.name)+' × '+i.qty).join(', ')}
 ${o.fulfilment?'<p>'+Object.values(JSON.parse(o.fulfilment)).map(esc).join(' · ')+'</p>':''}
 <select aria-label="Мәртебе"  data-order="${o.id}">${Object.entries({new:'Өтінім',paid:'Төленді',cancelled:'Бас тартылды'}).map(([k,v])=>'<option value="'+k+'" '+(o.status===k?'selected':'')+'>'+v+'</option>').join('')}</select></div>`).join('')||'Өтінім жоқ.'}`)
 if(path==='edit'){list=products.filter(p=>p.active);category='Барлығы';render()}
}
function clearProduct(){
 if(location.hash.startsWith('#flower-'))history.replaceState(null,'','#catalog')
 currentId=0
}
panel.addEventListener('close',()=>{if(panel.open)return;clearProduct();pass='';adminData=null;body.innerHTML=''})
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-act]')
 if(!btn)return
 const [act,raw]=btn.dataset.act.split(':'),id=Number(raw),p=list.find(x=>x.id===id)
 try{
 switch(act){
 case 'close':panel.close();break
 case 'reload':load();break
 case 'menu':show('Мәзір',button('home','Басты бет','')+button('browse','Каталог','')+button('delivery','Жеткізу','')+button('contact','Байланыс',''));break
 case 'home':case 'contact':panel.close();location.hash=act;break
 case 'delivery':show('Жеткізу және төлем','<p>Гүл шоғын таңдаңыз да, себеттен WhatsApp-қа өтіңіз. Дайын хабарламаны жіберіп, сатушымен мекенжайды, уақытты және жеткізу ақысын келісіңіз.</p><p>Өзіңіз алып кеткіңіз келсе, сатушыдан мекенжайды сұраңыз. Тапсырыс сатушы растағаннан кейін қабылданады. Төлем тәсілін сатушы хабарлайды.</p><a class="primary" href="https://wa.me/77088458107">'+icon('wa')+'Сатушыға жазу</a>');break
 case 'more':limit+=12;render();break
 case 'refine':refine();break
 case 'range':{
 const range=[[],['',15000],[15000,25000],[25000,'']][id]
 body.querySelector('[name=min]').value=range[0]
 body.querySelector('[name=max]').value=range[1];break}
 case 'save':fav=fav.includes(id)?fav.filter(n=>n!==id):[...fav,id];store('hearts',fav);render();product(id);break
 case 'copy':try{await navigator.clipboard.writeText(location.href);btn.textContent='Сілтеме көшірілді'}catch{btn.textContent=location.href}break
 case 'cart':basket();break
 case 'add':clearProduct();change(id,(cart[id]||0)+1);break
 case 'minus':change(id,cart[id]-1);break
 case 'remove':change(id,0);break
 case 'browse':jump();break
 case 'clearAll':case 'filter':case 'favs':case 'search':case 'clear':
 onlyFav=act==='favs';limit=12;category=act==='filter'?mainCats[id]:'Барлығы'
 if(act!=='filter'||!id){min='';max=''}
 el('searchbox').hidden=act!=='search';query.value='';render()
 if(!['clear','filter'].includes(act))jump()
 if(act==='search')query.focus({preventScroll:true})
 break
 case 'like':fav=fav.includes(id)?fav.filter(n=>n!==id):[...fav,id];store('hearts',fav);render();break
 case 'order':checkout();break
 case 'reset':cart={};draft={};change(0,0);break
 case 'admin':await dashboard();break
 case 'logout':panel.close();break
 case 'manage':show('Каталог',button('edit:0','Гүл шоғын қосу')+adminData.products.map(p=>button('edit:'+p.id,pic(p)+'<span>'+esc(p.name)+' · '+money(p.price)+(p.active?'':' (жасырын)')+'</span><small>Өзгерту</small>','adminrow')).join('')+button('admin','Артқа',''));break
 case 'edit':edit(id);break
 }
 }catch(err){btn.disabled=false;el('error').textContent=err.message}
})
document.addEventListener('submit',async e=>{
 e.preventDefault()
 const form=e.target,d=Object.fromEntries(new FormData(form))
 form.querySelector('button.primary').disabled=true
 try{
 if(form.id==='filterForm'){
 if(d.min&&d.max&&Number(d.min)>Number(d.max))throw Error('Жоғарғы баға төменгі бағадан кем болмауы керек.')
 category=d.cat;min=d.min;max=d.max;limit=12;render();jump()
 }else if(form.id==='checkout'){draft=d;await sendOrder(d)}
 else if(form.id==='login'){pass=d.key.trim();if(!pass)throw Error('Құпиясөзді енгізіңіз');await dashboard()}
 else{for(const key of ['id','price','active','image'])d[key]=Number(d[key]);await dashboard('edit',d)}
 }catch(err){if(form.id==='login')pass='';el('error').textContent=err.message;form.querySelector('button.primary').disabled=false}
})
body.onchange=async e=>{
 const id=e.target.dataset.order
 if(id)try{await dashboard('status',{id,status:e.target.value})}catch(err){el('error').textContent=err.message;e.target.value=adminData.orders.find(o=>o.id===id).status}
}
body.oninput=e=>{
 if(e.target.id==='lookup')body.querySelectorAll('.order').forEach(row=>row.hidden=!row.dataset.code.includes(e.target.value.trim().toLowerCase().replace('№','')))
 if(e.target.form?.id==='checkout')draft=Object.fromEntries(new FormData(e.target.form))
}
query.oninput=()=>{limit=12;render()};el('sorting').onchange=render
function active(){document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash===(location.hash||'#home')))}
function route(){
 active()
 const r=location.hash.match(/^#flower-(\d+)$/)
 if(r)product(Number(r[1]))
 else if(panel.open)panel.close()
}
window.onhashchange=route;active();load()
