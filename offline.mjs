import http from 'node:http'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {extname} from 'node:path'
import {spawn} from 'node:child_process'
const base=new URL('./dist/',import.meta.url)
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.png':'image/png','.glb':'model/gltf-binary'}
const routes=new Map()
for(const name of fs.readdirSync(base,{recursive:true})){
 const path=name.replaceAll('\\','/')
 if(types[extname(path)])routes.set('/'+path,new URL(path,base))
}
if(!routes.has('/index.html'))throw Error('Thiếu bản build trong dist')
const server=http.createServer((req,res)=>{
 const p=req.url.split('?')[0]
 if(/^\/assets\/[\w.-]+\.(js|css)$/.test(p)&&fs.existsSync(new URL(p.slice(1),base)))routes.set(p,new URL(p.slice(1),base))
 const file=routes.get(p==='/'||p==='/gallery'?'/index.html':p)
 if(!file||!['HEAD','GET'].includes(req.method)){res.writeHead(404);res.end();return}
 const stream=fs.createReadStream(fileURLToPath(file))
 stream.on('error',()=>res.destroy())
 res.writeHead(200,{'Content-Type':types[extname(file.pathname)],'Content-Length':fs.statSync(file).size,'X-Content-Type-Options':'nosniff'})
 if(req.method==='HEAD'){stream.destroy();res.end()}else stream.pipe(res)
})
server.listen(4180,'127.0.0.1',()=>{
 const url='http://127.0.0.1:4180/'
 console.log('Hỏa Tuyến 132  '+url+'   Ctrl+C để dừng')
 if(process.argv.includes('--open')&&process.platform==='win32')spawn('explorer.exe',[url],{windowsHide:true})
})
