import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try{
const p=await browser.newPage({viewport:{width:1366,height:768}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
await p.goto('http://127.0.0.1:4180/')
await p.screenshot({path:'qa/title.png'})
const go=name=>p.getByRole('button',{name,exact:true}).click()
await go('Bắt đầu ván mới')
await go('Chiến thuật')
await p.waitForSelector('.spatial #map')
await p.waitForTimeout(1000)
await p.locator('[data-at=e2]').click()
await p.locator('[data-at=c4]').click()
await p.waitForSelector('[data-at=c4] small')
await p.screenshot({path:'qa/release.png'})
console.log('Transferred',await p.evaluate(()=>performance.getEntriesByType('resource').reduce((a,r)=>a+r.transferSize,0)))
assert.deepEqual(errors,[])
}finally{await browser.close()}
