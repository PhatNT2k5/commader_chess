import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome'})
try{
const page=await b.newPage({viewport:{width:900,height:700}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
await page.goto('http://127.0.0.1:5173/gallery')
const go=async name=>page.getByRole('button',{name,exact:true}).click()
await page.waitForSelector('text=Đổi mẫu',{timeout:90000})
await go('1×')
for(let i=0;i<22;i++){
 const s=await page.locator('output').innerText()
 console.log(i,s)
 await page.screenshot({path:'qa/unit'+i+'.png'})
 assert(s.includes('Đủ bản đồ')&&s.includes('Đúng hướng'))
 if(i%2===0)for(const [j,title] of ['Di chuyển','Khai hỏa','Bị hạ'].entries()){
  if(i===20&&j<2)continue
  await go(title)
  await page.waitForTimeout(j===0?280:605)
  await page.screenshot({path:'qa/action'+i+'-'+j+'.png'})
  await page.getByText('Bỏ qua',{exact:true}).waitFor({state:'hidden',timeout:5000})
 }
 await go('Đổi mẫu')
}
console.log(errors)
assert.equal(errors.length,0)
}finally{await b.close()}
