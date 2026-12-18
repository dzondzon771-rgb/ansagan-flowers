import fs from 'node:fs'
const files={}
for(const path of ['index.html','style.css','app.js',...fs.readdirSync('assets').map(x=>'assets/'+x)]){
 const type={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',webp:'image/webp',woff2:'font/woff2'}[path.split('.').pop()]
 files[path==='index.html'?'/':'/'+path]=[type,fs.readFileSync(path,'base64')]
}
fs.mkdirSync('dist/server',{recursive:true})
fs.writeFileSync('dist/server/index.js','const files='+JSON.stringify(files)+';\n'+fs.readFileSync('worker.js','utf8'))
for(const dir of ['drizzle'])fs.cpSync(dir,'dist/'+dir,{recursive:true})
