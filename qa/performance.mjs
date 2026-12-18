import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',args:['--js-flags=--expose-gc','--enable-precise-memory-info']})
try{
const p=await b.newPage({viewport:{width:1920,height:1080}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
const read=()=>p.evaluate(()=>window.__HT132__.metrics())
const go=n=>p.getByRole('button',{name:n,exact:true}).click()
await p.goto('http://127.0.0.1:5173/?play')
await go('Sa bàn 3D')
await p.waitForFunction(()=>window.__HT132__?.metrics)
await p.waitForTimeout(3500)
console.log('initial',await read())
await p.screenshot({path:'qa/hd.png'})
for(let i=0;i<5;i++){
 await p.waitForTimeout(1050)
 console.log('1080p',await read())
}
await p.locator('[data-at=e2]').click()
await p.locator('[data-at=c4]').click()
await p.getByRole('button',{name:'Bỏ qua',exact:true}).click({timeout:1600}).catch(()=>{})
await p.waitForFunction(()=>window.__HT132__.read().turn===1)
await p.screenshot({path:'qa/carrier.png'})
const result=await p.evaluate(async()=>{
 const api=window.__HT132__
 const {start}=await import('/engine/game.ts')
 const frames=[]
 for(let i=0;i<4;i++){
  const state=start()
  state.b[5+11*5]=state.b[5+11*8]
  state.b[5+11*8]=[]
  api.load(state)
  const m=api.moves().find(m=>m.a===38&&m.z===60&&m.hit)
  if(!m)throw Error('No capture')
  const times=[]
  const startTime=performance.now()
  api.move(m)
  while(api.read().turn===0){
   await new Promise(r=>requestAnimationFrame(r))
   const t=performance.now()-startTime
   if(t>=1150&&t<=2250)times.push(t)
   if(t>8000)throw Error('Timeout')
  }
  frames.push(Math.round((times.length-1)*1000/(times.at(-1)-times[0])))
 }
 return frames
})
console.log('Blast FPS',result)
await p.goto('http://127.0.0.1:5173/gallery')
await p.waitForFunction(()=>window.__HT132__?.stress)
for(const n of [25,25,25,25,25]){
 console.log('effects',n,await p.evaluate(async n=>{
  await window.__HT132__.stress(n)
  window.gc?.()
  return {...window.__HT132__.metrics(),heap:performance.memory?.usedJSHeapSize}
 },n))
}
console.log(errors)
assert.equal(errors.length,0)
}finally{await b.close()}
