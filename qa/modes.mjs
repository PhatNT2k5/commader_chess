import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome'})
try{
const p=await b.newPage({viewport:{width:1366,height:768}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
p.setDefaultTimeout(12000)
await p.goto('http://127.0.0.1:5173/?play')
const go=n=>p.getByRole('button',{name:n,exact:true}).last().click()
const move=async(a,z)=>{for(const x of [a,z])await p.locator('[data-at='+x+']').click()}
await go('Menu');await p.screenshot({path:'qa/menu.png'});await go('Huấn luyện')
await p.locator('dialog button').first().click()
for(const [j,s] of ['d4d5','f5g6','f6f7','d3d6','b5e5','f5f4','d5h5','c1d1'].entries()){
 await move(s.slice(0,2),s.slice(2))
 await go(j===7?'Kết thúc':'Bài tiếp theo')
 console.log('lesson',j+1)
}
await go('Ván mới');await p.selectOption('#level','0');await p.selectOption('#minutes','5');await go('Tổng lực')
await move('f4','f6')
await p.waitForFunction(()=>window.__HT132__.read().history.length===3)
console.log('AI OK')
await go('Menu');await go('Lưu ván');await go('Hủy')
await go('Đi lại')
assert.equal(await p.evaluate(()=>window.__HT132__.read().history.length),1)
await go('Menu');await go('Tiếp tục ván đã lưu')
assert.equal(await p.evaluate(()=>window.__HT132__.read().history.length),3)
await go('Menu');await go('Xem lại');await go('Sau');await go('Trước');await go('Trở về')
await go('Menu');await go('Cài đặt');await p.screenshot({path:'qa/settings.png'});await go('Hủy')
assert.equal(errors.length,0,JSON.stringify(errors))
console.log('save, undo, replay, settings OK')
}finally{await b.close()}
