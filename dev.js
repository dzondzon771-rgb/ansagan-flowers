import './build.js'
import {connect} from './db.js'
import http from 'node:http'
const {default:worker}=await import('./dist/server/index.js')
const env={DB:connect('shop.sqlite'),SHOP_KEY:process.env.SHOP_KEY||'demo2026'}
const args=process.argv
const port=Number(process.env.PORT||(args.includes('--port')&&args[args.indexOf('--port')+1])||3000)
http.createServer(async(req,res)=>{
 const r=await worker.fetch(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:req,duplex:'half'}:{})}),env)
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
}).listen(port,'127.0.0.1',async()=>{
 const url='http://ansagan-flowers.localhost:'+port
 console.log('Ansagan Flowers  '+url+'  (Ctrl+C to stop)')
 if(process.platform==='win32'&&args.includes('--open')){
  const {execFile}=await import('node:child_process')
  execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],()=>{})
 }
})
