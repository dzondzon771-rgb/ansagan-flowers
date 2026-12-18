import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
export function connect(path){
 const db=new DatabaseSync(path)
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='products'").get())db.exec(fs.readFileSync('drizzle/0000_shop.sql','utf8'))
 if(!db.prepare('PRAGMA table_info(orders)').all().some(c=>c.name==='fulfilment'))db.exec(fs.readFileSync('drizzle/0001_fulfilment.sql','utf8'))
 return {prepare(sql){
 const stmt=db.prepare(sql)
 let vals=[]
 return {bind(...args){vals=args;return this},all(){return {results:stmt.all(...vals)}},first(){return stmt.get(...vals)},run(){return stmt.run(...vals)}}
 },batch:arr=>arr.map(q=>q.run())}
}
