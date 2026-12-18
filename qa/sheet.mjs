import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {readdirSync,readFileSync} from 'node:fs'
const b=await chromium.launch({channel:'chrome'})
try {
const p=await b.newPage({viewport:{width:1100,height:900}})
const dir=process.argv[2]||'art/renders'
const files=readdirSync(dir).filter(f=>dir==='art/renders'?f.endsWith('-3.png'):/^unit\d+.png$/.test(f))

await p.setContent('<style>body{margin:0;background:#222;display:grid;grid-template-columns:repeat(5,1fr)}img{width:100%}</style>'+files.map(f=>'<img src="'+'data:image/png;base64,'+readFileSync(dir+'/'+f).toString('base64')+'">').join(''))
await p.screenshot({path:'qa/'+(dir==='qa'?'overview':'render-sheet')+'.png',fullPage:true})
}finally{await b.close()}
