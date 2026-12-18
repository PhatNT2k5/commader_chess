import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {start,play,legal,label} from '../engine/game.ts'
const browser=await chromium.launch({channel:'chrome'})
try{
for(const [id,touch] of [[132,false],[12,true],[11,false],[16,true],[19,false]]){
 const page=await browser.newPage({hasTouch:touch,viewport:{width:touch?1024:1366,height:768}})
 page.setDefaultTimeout(12000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
 await page.goto('http://127.0.0.1:5173/?play')
 const tap=async loc=>touch?loc.tap():loc.click()
 const at=p=>page.locator('[data-at="'+label(p)+'"]')
 const btn=name=>page.getByRole('button',{name,exact:true})
 await tap(btn('Ván mới'))
 const spatial=id===11||id===16
 if(spatial)await page.selectOption('#dimension','1')
 await tap(btn('Chiến thuật'))
 if(spatial){
  await tap(btn('1×'));await tap(btn('2×'))
 }
 let g=start(true),count=0,seed=id
 const rand=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296
 while(!g.result){
  const all=[...legal(g)].filter(m=>m.i===-1&&!m.board), captures=all.filter(m=>m.hit)
  const list=captures.length?captures:all
  const m=list[Math.floor(rand()*list.length)]
  await tap(at(m.a))
  if(!count)await page.screenshot({path:'qa/'+(spatial?'3d-':'')+(touch?'touch':'mouse')+'.png'})
  await tap(at(m.z))
  if(all.filter(v=>v.a===m.a&&v.z===m.z).length>1)await tap(page.locator('dialog button').filter({hasText:m.stay?'Ném bom':'Đáp xuống'}))
  if(await btn('Xác nhận').isVisible())await tap(btn('Xác nhận'))
  g=play(g,[m]).state; count++
  assert.equal(await page.evaluate(()=>window.__HT132__.read().history.at(-1)),g.history.at(-1))
 }
 assert.equal(await page.evaluate(()=>window.__HT132__.read().result),g.result)
 console.log(id,touch,spatial,count,g.result,errors)
 assert.equal(errors.length,0)
 await page.close()
}
}finally{await browser.close()}
