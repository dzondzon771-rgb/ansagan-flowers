import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {connect} from './db.js'
import app from './dist/server/index.js'
const DB=connect(':memory:')
const doc=fs.readFileSync('index.html','utf8')
const nodes=Object.fromEntries([...doc.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],{value:'',addEventListener(){},showModal(){},querySelector(){return {setAttribute(){}}}}]))
nodes.sorting.selectedOptions=[{textContent:'Сұрыптау'}]
let target
const ctx=vm.createContext({URL,crypto,assert,console,window:{},location:{hash:'',assign(url){target=url}},document:{querySelectorAll:()=>[],querySelector:()=>({}),getElementById:id=>nodes[id],addEventListener(){}},fetch:(path,init)=>app.fetch(new Request('https://example.org'+path,init),{DB})})
await vm.runInContext(fs.readFileSync('app.js','utf8').replace('active();load()', 'active();(async()=>{await load();'+`
assert.equal(filtered.length,36)
assert.equal(el('grid').innerHTML.split('<article').length-1,12)
category='Раушандар';render();assert.equal(filtered.length,5)
min=20000;render();assert.equal(filtered.length,2)
category='Барлығы';min='';query.value='ирис';render();assert.equal(filtered.length,1)
product(filtered[0].id);assert.ok(body.innerHTML.includes('ирис'))
change(filtered[0].id,2);checkout()
assert.ok(body.innerHTML.includes('WhatsApp'))
await sendOrder({method:'Өзім алып кетемін',date:today(2),slot:'Түсте',wish:'Мерекеңмен!'})
})()`),ctx)
assert.ok(new URL(target).searchParams.get('text').includes('Мерекеңмен!'))
assert.equal(DB.prepare('SELECT total FROM orders').first().total,23800)
console.log('OK: catalog filters, product, cart, pickup, message')
