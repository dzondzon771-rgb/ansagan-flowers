import http from 'node:http'
import {connect} from './postgres.js'
import worker from './dist/server/index.js'
const {DATABASE_URL,SHOP_KEY,PORT}=process.env
if(!SHOP_KEY||SHOP_KEY.length<16)throw Error('Configure a strong SHOP_KEY (16+ characters)')
if(!DATABASE_URL && process.env.SHOP_DEMO!=='1')throw Error('Configure DATABASE_URL for persistent storage')
const DB=DATABASE_URL?await connect(DATABASE_URL):(await import('./db.js')).connect('shop.sqlite')
const env={DB,SHOP_KEY}
const requests=new Map()
setInterval(()=>requests.clear(),60000).unref()
http.createServer(async(req,res)=>{
  try{
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Referrer-Policy','no-referrer')
    const url=new URL(req.url,'http://localhost')
    if(url.pathname==='/healthz'){await env.DB.prepare('SELECT 1').first();res.end('OK');return}
    if(!['POST','GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
    let body
    if(req.method==='POST'){
      const id=(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',').at(-1).trim()
      const count=(requests.get(id)||0)+1
      requests.set(id,count)
      if(count>45){res.writeHead(429,{'Content-Type':'application/json'}).end('{"error":"Бір минуттан кейін қайталаңыз."}');return}
      const chunks=[]
      let size=0
      for await(const chunk of req){
        size+=chunk.length
        if(size>48000){res.writeHead(413).end();return}
        chunks.push(chunk)
      }
      body=Buffer.concat(chunks)
    }
    const response=await worker.fetch(new Request(url,{method:req.method==='HEAD'?'GET':req.method,headers:req.headers,body}),env)
    res.writeHead(response.status,Object.fromEntries(response.headers))
    res.end(req.method==='HEAD'?undefined:Buffer.from(await response.arrayBuffer()))
  }catch{res.writeHead(503).end()}
}).listen(Number(PORT||3000),'0.0.0.0')
