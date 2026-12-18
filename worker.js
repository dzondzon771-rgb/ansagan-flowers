const catalog=[
 ['Нәзіктік','11 қызғылт пион','Пиондар',24500,0],
 ['Махаббат','21 қызыл раушан','Раушандар',21900,1],
 ['Ақ таң','15 ақ қызғалдақ','Қызғалдақтар',12500,2],
 ['Күлгін арман','Гортензия, сирень және раушан','Аралас гүлдер',18900,3],
 ['Көктем','15 қызғылт қызғалдақ','Қызғалдақтар',13500,4],
 ['Ақ тілек','15 ақ раушан мен эвкалипт','Раушандар',16900,5],
 ['Шабдалы','Раушан, маттиола және түймедақ','Аралас гүлдер',19900,6],
 ['Күн шуағы','Дала түймедақтары','Түймедақтар',9900,7],
 ['Қызғылт бұлт','Қораптағы пион мен раушан','Аралас гүлдер',27900,8],
 ['Көк аспан','5 көгілдір гортензия','Гортензиялар',22500,9],
 ['Күн сәулесі','5 күнбағыс пен дала гүлдері','Күнбағыстар',14500,10],
 ['Таң шапағы','5 бұтақ қызғылт лалагүл','Лалагүлдер',17900,11],
 ['Ақ бұлт','Ақ гипсофила шоғы','Гипсофила',8900,12],
 ['Қызыл іңір','17 қызғылт сары қызғалдақ','Қызғалдақтар',14900,13],
 ['Күлгін кеш','19 күлгін ирис','Иристер',11900,14],
 ['Сымбат','9 ақ калла','Каллалар',21900,15],
 ['Шаттық','11 қызғылт және ақ гербера','Гербералар',12900,16],
 ['Алтын күн','15 сары раушан','Раушандар',15900,17],
 ['Жұпар','Ақ және күлгін эустома','Эустомалар',16500,18],
 ['Бақыт','21 қызғылт қалампыр','Қалампырлар',13900,19],
 ['Алау','15 қызыл қызғалдақ','Қызғалдақтар',12900,20],
 ['Ақ ұлпа','9 бұтақ ақ хризантема','Хризантемалар',10900,21],
 ['Бал шәрбат','11 шабдалы түсті ранункулюс','Ранункулюстер',23900,22],
 ['Сағыныш','11 бұтақ қызғылт альстромерия','Альстромериялар',11500,23],
 ['Лаванда','Хош иісті кептірілген лаванда','Лаванда',7900,24],
 ['Маржан','9 маржан түсті пион','Пиондар',21900,25],
 ['Айшуақ','Қызыл жолақты амариллис пен эвкалипт','Амариллистер',18500,26],
 ['Іңкәрлік','Қораптағы қызыл раушандар','Қораптағы гүлдер',29500,27],
 ['Жазғы бақ','Себеттегі раушан мен түймедақ','Себеттегі гүлдер',26500,28],
 ['Салтанат','Қораптағы күлгін орхидея мен ақ раушан','Қораптағы гүлдер',34500,29],
 ['Ақ қар','5 ақ гортензия','Гортензиялар',22900,30],
 ['Сүйіктім','35 қызғылт және ақ раушан','Раушандар',37900,31],
 ['Самал','Дельфиниум, түймедақ және раушан','Аралас гүлдер',19900,32],
 ['Мамыр','Күлгін фрезия шоғы','Фрезиялар',15900,33],
 ['Ақ арман','11 ақ пион мен эвкалипт','Пиондар',25900,34],
 ['Мейірім','Шабдалы түсті бұталы раушан','Раушандар',17900,35]
]
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const bad=(msg='Деректерді тексеріңіз',status=400)=>json({error:msg},status)
async function products(db){
 const query='SELECT * FROM products ORDER BY id'
 let all=(await db.prepare(query).all()).results
 const seedId=i=>i<9?i+1:1000+i
 if(catalog.some((_,i)=>!all.some(p=>p.id===seedId(i)))){
   await db.batch(catalog.map((p,i)=>db.prepare('INSERT OR IGNORE INTO products(id,name,details,category,price,image) VALUES (?,?,?,?,?,?)').bind(seedId(i),...p)))
   all=(await db.prepare(query).all()).results
 }
 return all
}
async function api(r,env,path){
 const db=env.DB
 if(path==='/api/products'&&r.method==='GET') return json((await products(db)).filter(p=>p.active))
 if(r.method!=='POST'||r.headers.get('Content-Type')!=='application/json')return bad()
 const raw=await r.text()
 if(raw.length>16000)return bad()
 const b=JSON.parse(raw)
 if(path==='/api/orders'){
   if(!Array.isArray(b.items)||!b.items.length||b.items.length>50||!/^\w{8}-[a-f0-9-]{27}$/.test(b.id)||new Set(b.items.map(i=>i.id)).size!==b.items.length)return bad()
   const day=new Date(Date.now()+18000000).toISOString().slice(0,10)
   const last=new Date(Date.now()+18000000+90*86400000).toISOString().slice(0,10)
   const {method,date,slot}=b
   if(!['Жеткізу','Өзім алып кетемін'].includes(method)||!['Келісу бойынша','Таңертең','Түсте','Кешке'].includes(slot)||
      typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<day||date>last||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return bad('Алу күні мен уақытын тексеріңіз.')
   const fulfilment=JSON.stringify({method,date,slot})
   const list=await products(db),items=[]
   let total=0
   for(const i of b.items){
     const p=list.find(x=>x.id===i.id&&x.active)
     if(!p||p.price!==i.price||p.name!==i.name)return bad('Каталог өзгерді. Бетті жаңартып, себетті тексеріңіз.',409)
     if(!Number.isInteger(i.qty)||i.qty<1||i.qty>99)return bad()
     total+=p.price*i.qty
     items.push({id:p.id,name:p.name,qty:i.qty,price:p.price})
   }
   await db.prepare('INSERT OR IGNORE INTO orders(id,created,items,total,fulfilment) VALUES(?,?,?,?,?)').bind(b.id,Date.now(),JSON.stringify(items),total,fulfilment).run()
   const saved=await db.prepare('SELECT items,fulfilment FROM orders WHERE id=?').bind(b.id).first()
   if(saved.items!==JSON.stringify(items)||saved.fulfilment!==fulfilment)return bad()
   const msg=['Сәлеметсіз бе! Гүлге тапсырыс бергім келеді.','Тапсырыс №'+b.id.slice(0,8).toUpperCase(),...items.map(i=>i.name+' × '+i.qty+' — '+i.price*i.qty+' ₸'),'Барлығы: '+total+' ₸',method+' · '+date.split('-').reverse().join('.')+' · '+slot,'Тапсырысты растай аласыз ба?'].join('\n')
   return json({url:'https://wa.me/77088458107?text='+encodeURIComponent(msg),total})
 }
 if(!env.SHOP_KEY||r.headers.get('X-Shop-Key')!==env.SHOP_KEY)return bad('Құпиясөз қате',403)
 if(path==='/api/status'){
   if(!['paid','cancelled','new'].includes(b.status))return bad()
   await db.prepare("UPDATE orders SET status=?,confirmed=? WHERE id=? AND status<>?").bind(b.status,b.status==='paid'?Date.now():null,b.id,b.status).run()
 }else if(path==='/api/edit'){
   const {id,name,details,category,price,image,active}=b
   if(![name,details,category].every(s=>typeof s==='string'&&s.trim()&&s.length<=80)||!Number.isInteger(price)||price<1||price>1000000||!Number.isInteger(image)||image<0||image>=catalog.length||![1,0].includes(active))return bad()
   const vals=[name,details,category,price,image,active]
   if(id)await db.prepare('UPDATE products SET name=?, details=?, category=?, price=?, image=?, active=? WHERE id=?').bind(...vals,id).run()
   else await db.prepare('INSERT INTO products(name,details,category,price,image,active) VALUES(?,?,?,?,?,?)').bind(...vals).run()
 }else if(path!=='/api/admin')return bad()
 const today=Math.floor((Date.now()+18000000)/86400000)*86400000-18000000
 const stats=await db.prepare("SELECT COUNT(*) n,SUM(total) revenue,AVG(total) avg,MIN(total) low,MAX(total) high FROM orders WHERE status='paid' AND confirmed>=? AND confirmed<?").bind(today,today+86400000).first()
 return json({products:await products(db),orders:(await db.prepare('SELECT * FROM orders ORDER BY created DESC LIMIT 150').all()).results,stats})
}
export default {async fetch(r,env){
 const path=new URL(r.url).pathname
 if(path.startsWith('/api/')){
   try{return await api(r,env,path)}catch(e){if(e instanceof SyntaxError||e instanceof TypeError)return bad();return bad('Дерекқормен байланыс үзілді. Қайта көріңіз.',503)}
 }
 const entry=files[path]
 if(!Array.isArray(entry))return new Response('Табылмады',{status:404})
 return new Response(Uint8Array.from(atob(entry[1]),c=>c.charCodeAt(0)),{headers:{'Content-Type':entry[0],'Cache-Control':path.endsWith('webp')?'public,max-age=86400':'no-cache','X-Content-Type-Options':'nosniff'}})
}}
