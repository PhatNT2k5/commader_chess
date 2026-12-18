import {chromium} from 'playwright'
const b=await chromium.launch({channel:'chrome'})
try{
const page=await b.newPage({viewport:{width:1366,height:768}})
page.on('pageerror',console.error)
page.on('console',msg=>{if(msg.type()!=='debug')console.log(msg.text().slice(0,300))})
page.setDefaultTimeout(15000)
const go=async n=>page.getByRole('button',{name:n,exact:true}).click()
const snap=async name=>page.screenshot({path:'qa/'+name+'.png'})
await page.goto('http://127.0.0.1:5173/gallery')
await page.waitForSelector('output:not(:empty)')
await page.waitForTimeout(2000)
for(let i=0;i<4;i++){
 console.log(await page.locator('output').innerText())
 await snap('sample'+i)
 await go('Đổi mẫu')
}
await go('Khai hỏa')
await page.waitForTimeout(1260);await snap('fire')
await page.goto('http://127.0.0.1:5173/?play')
await go('Sa bàn 3D')
await page.waitForTimeout(3500);await snap('board')
console.log(await page.evaluate(()=>window.__HT132__.metrics()))
await page.locator('[data-at=f4]').click()
await page.locator('[data-at=f6]').click()
await page.waitForTimeout(2000)
await page.waitForFunction(()=>window.__HT132__.read().turn===1)
console.log('move passed')
}finally{await b.close()}
