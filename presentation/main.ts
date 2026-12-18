import './home.css'
import {start,legal,play,preview,pos,label,zone,threats,x,y,water,sides,type State,type Move,type Side} from '../engine/game.ts'
import {rules,type Kind} from '../engine/rules.config.ts'
import {unlock,sfx} from './audio.ts'
// Browsers only allow audio after a user gesture: start it on the first click or key.
for(const type of ['pointerdown','keydown'])window.addEventListener(type,unlock,{capture:true})
const $=(s:string)=>document.querySelector<HTMLElement>(s)!
const glyph:Record<Kind,string>={
 K:'M3 7l5 4 4-8 4 8 5-4-2 12H5Z M6 16h12',
 S:'M2 13l10-3 10 3-4 6H6Z M7 11V7h10v4M12 7V2M4 22h16',
 F:'M11 3h2l1 6 8 5v2l-8-2v4l3 2v1H7v-1l3-2v-4l-8 2v-2l8-5Z',
 T:'M3 14h18l-2 5H5Z M6 14l2-6h7l2 6M14 9l8-5M8 16h8',
 P:'M4 19L20 3M8 18h13M6 15a4 4 0 1 0 .1 0M10 14l11-10',
 R:'M10 18V8l3-6 3 6v10Z M10 13l-4 6h14l-4-6M13 19v3',
 H:'M3 20V9l9-5 9 5v11Z M9 20v-7h6v7M12 4V1',
 A:'M4 4l6 11h4l6-11M6 4l5 9M18 4l-5 9M12 15v4M4 20h16',
 I:'M3 6l9 6 9-6M3 12l9 6 9-6',
 D:'M12 3l3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z',
 E:'M3 19V9h18v10M3 17q9-13 18 0M7 5v4m10-4v4'}
let g=start(),selected=-1,index=-1,actions:Move[]=[],history:{g:State,m:Move[]}[]=[],covered=[false,false]
const dialog=document.querySelector('dialog')!
function button(el:HTMLElement,name:string,fn:()=>void,active=false){
 const b=document.createElement('button');b.textContent=name;b.onclick=fn;b.classList.toggle('active',active);el.append(b);return b
}
function ask(title:string,desc:string,options:[string,()=>void][]){
 dialog.querySelector('.params')?.remove()
 $('dialog h2').textContent=title;$('dialog p').textContent=desc;$('footer').replaceChildren()
 for(const [name,fn] of options)button($('footer'),name,()=>{dialog.close();fn()})
 button($('footer'),'Hủy',()=>dialog.close());dialog.showModal()
}
let level=-1,seconds=0,remaining=[0,0],worker:Worker|undefined,lesson=-1,replay=false,clockStart=performance.now()
const lessons=[
 ['Đi bộ binh','c1:K k12:k d4:I','d4','d5','Bộ binh đi một bước ngang hoặc dọc.'],
 ['Đi chéo','c1:K k12:k f5:D','f5','g6','Dân quân đi được cả bốn hướng chéo.'],
 ['Vượt ngầm','c1:K k12:k f6:R','f6','f7','Đưa tên lửa qua ngầm f.'],
 ['Bắn qua vật cản','c1:K k12:k d3:P d4:I d6:t','d3','d6','Pháo được bắn qua đầu đồng đội.'],
 ['Pháo hạm','c1:K k12:k b5:S e5:t','b5','e5','Tàu bắn sâu vào đất liền rồi giữ vị trí.'],
 ['Lên xe','c1:K k12:k f4:T f5:I','f5','f4','Cho bộ binh lên xe tăng.'],
 ['Thoát phòng không','c1:K k12:k d5:F d6:a','d5','h5','Rời khỏi vùng hỏa lực đang trùm lên máy bay.'],
 ['Gỡ chiếu','c1:K k12:k c3:t','c1','d1','Tư lệnh đang bị xe tăng uy hiếp.']
]
const clock=document.createElement('div')
clock.id='clock';$('#turn').after(clock)
function cancelAI(){worker?.terminate();worker=undefined}
function runAI(){
 if(level<0||g.turn===0||g.result||lesson>=0||replay||worker)return
 worker=new Worker(new URL('../ai/worker.ts',import.meta.url),{type:'module'})
 $('#unit').textContent='Thanh Triều đang tính nước…'
 worker.onmessage=e=>{cancelAI();if(e.data&&!g.result){actions=[e.data];void finish()}}
 worker.onerror=()=>{cancelAI();level=-1;$('#unit').textContent='Máy gặp lỗi. Chuyển sang hai người.'}
 worker.postMessage({g,level})
}
function refreshClock(){
 const now=performance.now(),dt=(now-clockStart)/1000
 clockStart=now
 if(!seconds||replay||lesson>=0){clock.textContent='';return}
 if(!playing&&!g.result&&!dialog.open){
  remaining[g.turn]=Math.max(0,remaining[g.turn]-dt)
  if(!remaining[g.turn]){
   cancelAI();g={...g,result:sides[1-g.turn]+' thắng · Hết giờ'};reset()
  }
 }
 clock.textContent=remaining.map((t,i)=>sides[i]+' '+Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')).join('   ')
}
function begin(tactical:boolean){
 document.body.classList.remove('home')
 covered=[false,false]
 cancelAI();lesson=-1;history=[];remaining=[seconds,seconds];g=start(tactical);reset()
}
function newGame(){
 ask('Ván mới','Chọn chế độ để bắt đầu lại.',[false,true].map(v=>[v?'Chiến thuật':'Tổng lực',()=>{
  level=Number($('#level').getAttribute('data-value')??-1)
  seconds=Number(($('dialog select#minutes') as HTMLSelectElement).value)*60
  begin(v)
  if(($('#dimension') as HTMLSelectElement).value!==String(Number(spatial)))mode.click()
 }]))
 const row=document.createElement('div')
 row.innerHTML='<label>ĐỐI THỦ<select id="level"><option value="-1">Hai người trên máy</option><option value="0">Tập sự · 0,3 giây</option><option value="1">Trinh sát · 1 giây</option><option value="2">Sĩ quan · 2,5 giây</option><option value="3">Tư lệnh · 5 giây</option></select></label><label>ĐỒNG HỒ<select id="minutes"><option value="0">Không giới hạn</option><option value="5">5 phút</option><option value="10">10 phút</option><option value="30">30 phút</option></select></label><label>SA BÀN<select id="dimension"><option value="1">3D</option><option value="0">2D</option></select></label>'
 $('footer').before(row);row.className='params'
 const l=$('#level') as HTMLSelectElement
 l.value=String(level);l.dataset.value=l.value;l.onchange=()=>{l.dataset.value=l.value}
 ;($('#minutes') as HTMLSelectElement).value=String(seconds/60)
 ;($('#dimension') as HTMLSelectElement).value=String(Number(spatial||document.body.classList.contains('home')))
}
let backup:{g:State,history:typeof history,seconds:number,level:number,remaining:number[]}|undefined
function hold(){
 cancelAI()
 backup??={g,history,level,remaining,seconds}
}
function resume(){
 covered=[false,false]
 if(backup){({g,history,level,remaining,seconds}=backup);backup=undefined}
 replay=false;lesson=-1;reset();runAI()
}
function teach(n:number){
 document.body.classList.remove('home')
 hold();lesson=n;level=-1;history=[];g=start(false,lessons[n][1]);covered=[false,n===6];reset()
}
function review(){
 if(!history.length)return
 hold();replay=true
 const record=history,last=g
 function step(i:number){
  g=record[i]?.g??last;history=record.slice(0,i);reset()
  const panel=$('#actions');panel.replaceChildren()
  button(panel,'Trước',()=>step(i-1)).disabled=i===0
  button(panel,'Sau',()=>step(i+1)).disabled=i===record.length
  button(panel,'Trở về',resume)
  $('#turn').textContent='Xem lại · '+i+' / '+record.length
 }
 step(0)
}
function storeGame(){
 localStorage.setItem('ht132',JSON.stringify({initial:history[0]?.g??g,steps:history.map(h=>h.m),level,seconds,remaining,result:g.result}))
}
function restoreGame(){
 document.body.classList.remove('home')
 const data=JSON.parse(localStorage.getItem('ht132')!)
 let state:State=data.initial
 const past:typeof history=[]
 for(const m of data.steps){
  past.push({g:state,m});state=play(state,m).state
 }
 cancelAI();g=state;history=past;level=data.level;seconds=data.seconds;remaining=data.remaining
 g.result=data.result;reset();runAI()
}
function glossary(){
 ask('Tra cứu quân','',[])
 const grid=document.createElement('div');grid.className='params'
 for(const k of Object.keys(rules) as Kind[]){
  const [name,move,eat,diag,points]=rules[k]
  button(grid,name,()=>{
   $('dialog p').textContent=name+' · '+points+' điểm. '+(k==='H'?'Đứng yên, trú ẩn cho tư lệnh.':'Đi '+(k==='K'?'không giới hạn':move)+', ăn '+eat+'. '+(diag?'Tám hướng.':'Ngang và dọc.'))+' '+({F:'Bay qua vật cản, có thể ném bom rồi về.',P:'Ăn vượt vật cản.',S:'Chỉ bắn vào đất liền trong tầm 3.',R:'Chéo 1, phòng không bán kính 2.',A:'Phòng không bán kính 1.',E:'Chở một quân nặng qua sông.',T:'Chở một tư lệnh, dân quân hoặc bộ binh.',K:'Không được đối mặt tư lệnh địch.',I:'Có thể lên xe tăng, máy bay hoặc tàu.',D:'Có thể lên xe tăng, máy bay hoặc tàu.',H:''})[k]
  })
 }
 $('footer').before(grid)
 grid.querySelector('button')!.click()
}
function menu(){
 const opts:[string,()=>void][]=[['Ván mới',newGame],['Lưu ván',()=>{storeGame();ask('Đã lưu','Bạn có thể tiếp tục trên trình duyệt này.',[])}]]
 if(localStorage.getItem('ht132'))opts.push(['Tiếp tục ván đã lưu',restoreGame])
 if(history.length)opts.push(['Xem lại',review])
 opts.push(['Huấn luyện',()=>ask('Tám bài thực hành','Chọn bài để thử ngay trên sa bàn.',lessons.map((l,i)=>[(i+1)+'. '+l[0],()=>teach(i)]))],['Tra cứu quân',glossary],['Cài đặt',settings])
 ask('Hỏa Tuyến 132','Tổng lực yêu cầu chiếu hết. Chế độ chiến thuật còn cho phép thắng khi diệt cả hai tàu, cả hai máy bay hoặc đủ hai bộ binh, hai xe tăng và hai pháo binh.',opts)
}
function settings(){
 ask('Cài đặt','Thay đổi có hiệu lực ngay.',[])
 const grid=document.createElement('div');grid.className='params'
 for(const [key,name,initial] of [['sfx','Hiệu ứng',65],['music','Nhạc nền',25],['air','Môi trường',20],['quality','Độ phân giải 3D',100]] as const){
  const el=document.createElement('label');el.textContent=name
  const slider=document.createElement('input');slider.type='range';slider.min=key==='quality'?'50':'0';slider.max='100'
  slider.value=localStorage.getItem(key)??String(initial)
  slider.oninput=()=>localStorage.setItem(key,slider.value);el.append(slider);grid.append(el)
 }
 for(const [key,name] of [['flash','Giảm chớp'],['shake','Giảm rung'],['zoom','Tắt cận cảnh']]){
  const el=document.createElement('label');el.textContent=name
  const check=document.createElement('input');check.type='checkbox';check.checked=localStorage.getItem(key)==='1'
  check.onchange=()=>localStorage.setItem(key,check.checked?'1':'0');el.append(check);grid.append(el)
 }
 $('footer').before(grid)
}
if(location.pathname!=='/gallery')setInterval(refreshClock,200)

function reset(){selected=index=-1;actions=[];draw()}
let world:Awaited<ReturnType<typeof import('./world.ts').createWorld>>|undefined
let spatial=false,playing=false
async function finish(){
 if(playing)return
 if(lesson>=0&&(label(actions[0].a)!==lessons[lesson][2]||label(actions[0].z)!==lessons[lesson][3])){
  reset();return
 }
 const next=play(g,actions)
 if(spatial&&world){
  playing=true;document.body.classList.add('playing')
  try{world.unlock();await world.show(g,next.events)}
  catch(error){console.error(error)}
  finally{playing=false;document.body.classList.remove('playing')}
 }
 history.push({g,m:actions});g=next.state;reset()
 if(g.result)sfx.victory()
 else if(next.events.some(e=>e.type==='CHECK'))sfx.check()
 else sfx.turn()
 if(lesson>=0){
  const opts:[string,()=>void][]=[['Kết thúc',resume]]
  if(lesson<7)opts.unshift(['Bài tiếp theo',()=>teach(lesson+1)])
  ask('Hoàn thành bài '+(lesson+1),lessons[lesson][4],opts)
  return
 }
 runAI()
}
function choose(m:Move){
 const run=()=>{
  sfx.confirm()
  actions.push(m)
  if(m.i<0)return finish()
  const {state,used}=preview(g,actions)
  index=state.b[m.a].findIndex(u=>!used.includes(u))
  if(index<0)return finish()
  draw()
 }
 const lost=g.b.some(t=>t[0]?.s===g.turn&&t[0]?.k==='F'&&zone(g.b,g.b.indexOf(t),g.turn?0:1).length)&&play(g,[...actions,m]).events.some(e=>e.type==='INTERCEPT')
 if(m.crash)ask('Máy bay sẽ bị bắn rơi',m.hit?'Mục tiêu cũng bị tiêu diệt.':'Không tiêu diệt được mục tiêu.',[['Xác nhận',run]])
 else if(lost)ask('Máy bay đang bị uy hiếp','Nếu kết thúc lượt này, bạn sẽ mất máy bay chưa thoát khỏi vùng phòng không.',[['Xác nhận',run]])
 else run()
}
function draw(){
 const {state:q,used}=preview(g,actions)
 const b=q.b,attacks=threats(b,g.turn),t=b[selected]??[],u=t[Math.max(index,0)]
 const list=u?[...legal(q,selected,index,used)]:[]
 const focus=(document.activeElement as HTMLElement)?.dataset.at
 const map=$('#map');map.replaceChildren()
 for(let j=0;j<132;j++){
  const p=(11-y(j))*11+x(j),v=b[p][0],dest=list.filter(m=>m.z===p),name=label(p)
  const el=button(map,'',()=>{
   if(g.result||worker||playing||replay)return
   if(dest.length>1)return ask('Chọn cách tấn công',name.toUpperCase(),dest.map(m=>[(m.stay?'Ném bom rồi về':'Đáp xuống')+(m.crash?' · Sẽ mất máy bay':''),()=>choose(m)]))
   if(dest.length)return choose(dest[0])
   if(actions.length)return
   if(selected===p)sfx.deselect();else if(v?.s===g.turn)sfx.select();else if(selected>=0)sfx.invalid()
   selected=selected===p?-1:p;index=-1;draw()
  })
  el.dataset.at=name;el.dataset.p=String(p)
  el.className=[x(p)<2?'sea':water(p)?'shore':'',y(p)===5?'river':'',[5,7].includes(x(p))&&y(p)===5?'ford':'',selected===p?'selected':'',attacks.includes(p)?'check':'',history.at(-1)?.m.some(m=>m.a===p||m.z===p)?'recent':''].join(' ')
  if(y(p)===0)el.dataset.x=name[0]
  if(x(p)===0)el.dataset.y=String(y(p)+1)
  for(const s of [0,1] as Side[])if(covered[s]&&zone(b,p,s).length)el.classList.add('zone'+s)
  el.title=name+(v?' · '+sides[v.s]+' · '+b[p].map(w=>rules[w.k][0]).join(', '):'')
  el.setAttribute('aria-label',el.title)
  if(v)el.innerHTML='<span class="token s'+v.s+'"><svg viewBox="0 0 24 24"><path d="'+glyph[v.k]+'"/></svg>'+(v.h?'<b>★</b>':'')+(b[p].length>1?'<small>'+b[p].length+'</small>':'')+'</span>'
  if(dest.length){
   const m=dest[0]
   el.innerHTML+='<i>'+(m.crash?'×':m.board?'+':m.hit?m.stay?'◎':'◇':'●')+'</i>'
   el.dataset.mark=m.crash?'crash':m.board?'board':m.hit?m.stay?'fire':'hit':'move'
  }
 }
 if(focus)map.querySelector<HTMLElement>('[data-at="'+focus+'"]')?.focus({preventScroll:true})
 $('#turn').innerHTML='<label>'+(g.tactical?'CHIẾN THUẬT':'TỔNG LỰC')+' &nbsp; / &nbsp; LƯỢT '+(history.length+1)+'</label><h2 class="color'+g.turn+'">'+(g.result||sides[g.turn])+'</h2>'+(attacks.length&&!g.result?'⚠ Tư lệnh bị chiếu':'')
 $('#unit').innerHTML=u?'<label>'+label(selected).toUpperCase()+' &nbsp; / &nbsp; '+sides[u.s]+'</label><h2>'+rules[u.k][0]+(u.h?' ★':'')+'</h2>'+rules[u.k][4]+' điểm · '+new Set(list.map(m=>m.z)).size+' đích hợp lệ':'<label>ĐIỀU QUÂN</label><p>Chọn quân của bạn rồi chọn giao điểm được đánh dấu. Dấu + cho phép lên phương tiện.</p>'
 const stack=$('#stack');stack.replaceChildren()
 if(!replay&&!worker&&u?.s===g.turn&&(t.length>1||actions.length)){
  if(!actions.length)button(stack,'Cả chồng',()=>{index=-1;draw()},index<0)
  t.forEach((v,i)=>{if(!used.includes(v))button(stack,rules[v.k][0],()=>{index=i;draw()},index===i)})
  if(actions.length){button(stack,'Hoàn tất',finish,true);button(stack,'Hủy triển khai',reset)}
 }
 $('#tools').innerHTML='<label>VÙNG PHÒNG KHÔNG</label>'
 sides.forEach((s,i)=>button($('#tools'),s,()=>{covered[i]=!covered[i];draw()},covered[i]))
 $('#score').innerHTML=sides.map((s,i)=>'<p class="color'+i+'">'+s+' <strong>'+[...g.lost[1-i]].reduce((a,k)=>a+rules[k as Kind][4],0)+' đ</strong></p>').join('')
 if(g.lost.some(Boolean)){
  const losses=button($('#score'),'Quân đã ăn',()=>{
   const text=sides.map((name,s)=>{
    const taken=[...g.lost[1-s]] as Kind[]
    return name+' · '+([...new Set(taken)].map(k=>rules[k][0]+' × '+taken.filter(n=>n===k).length).join(', ')||'Chưa ăn quân')
   })
   ask('Quân đã ăn',text.join('\n\n'),[])
  })
  losses.style.width='100%'
 }
 $('#log').replaceChildren()
 history.slice().reverse().forEach(({g,m},i)=>{
  const row=document.createElement('div')
  row.innerHTML='<label>'+String(history.length-i).padStart(2,'0')+'</label> '+rules[g.b[m[0].a][Math.max(0,m[0].i)].k][0]+'<strong>'+m.map(v=>label(v.a)+(v.hit?' × ':' → ')+label(v.z)).join(', ')+'</strong>'
  $('#log').append(row)
 })
 if(!history.length)$('#log').textContent='Chưa có nước đi.'
 if(spatial)world?.sync(q)
 document.body.classList.toggle('alert',attacks.length>0)
 const controls=$('#actions');if(replay)return;controls.replaceChildren()
 if(lesson>=0){
  const l=lessons[lesson]
  $('#unit').textContent=l[0]+' · '+l[4]+' '+l[2]+' → '+l[3]
  button(controls,'Thoát bài',resume);return
 }
 if(replay)return
 button(controls,'Đi lại',()=>{cancelAI();g=history.pop()!.g;if(level>=0&&g.turn&&history.length)g=history.pop()!.g;reset()}).disabled=!history.length||!!actions.length
 button(controls,'Ván mới',newGame)
 button(controls,'Menu',menu)
 if(worker)$('#unit').textContent='Thanh Triều đang tính nước…'
}
document.addEventListener('keydown',e=>{
 if(dialog.open||playing||replay||document.body.classList.contains('home'))return
 if(e.key==='Escape')reset()
 const step:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:11,ArrowDown:-11}
 if(step[e.key]){
  e.preventDefault()
  const a=(document.activeElement as HTMLElement).dataset.at
  if(a&&((x(pos(a))===0&&e.key==='ArrowLeft')||(x(pos(a))===10&&e.key==='ArrowRight')||(y(pos(a))===0&&e.key==='ArrowDown')||(y(pos(a))===11&&e.key==='ArrowUp')))return
  $('[data-at="'+label(a?pos(a)+step[e.key]:pos('g5'))+'"]').focus()
 }
})
if(import.meta.env.DEV)Object.assign(window,{__HT132__:{load:(s:State)=>{cancelAI();g=s;history=[];reset()},move:(m:Move)=>{actions=[m];finish()},read:()=>g,moves:()=>[...legal(g)]}})
const mode=button($('header').parentElement!,'Sa bàn 3D',async()=>{
 if(replay||playing)return
 mode.disabled=true
 try{
  world??=await (await import('./world.ts')).createWorld()
  spatial=!spatial
  document.body.classList.toggle('spatial',spatial)
  if(spatial){world.container.append($('#map'));if(world.container.hidden)world.toggle(true)}
  else{$('article').append($('#map'));world.toggle(false)}
  mode.textContent=spatial?'Bàn 2D':'Sa bàn 3D'
  draw()
 }catch(err){
  document.querySelector('#world')?.remove()
  ask('Không mở được sa bàn',String(err),[])
 }finally{mode.disabled=false}
})
button($('header').parentElement!,'Thư viện 3D',()=>window.open('/gallery','_blank','noopener'))
if(location.pathname==='/gallery'){
 document.body.classList.add('gallery')
 void import('./world.ts').then(m=>m.createWorld(true))
}else{
 draw()
 const home=document.createElement('section')
 home.id='home'
 home.innerHTML='<div class="hero"><div class="scope"></div><img src="/cover.png" alt="Xe tăng Sơn Lôi"><div class="tag">04 &nbsp; / &nbsp; XE TĂNG &nbsp; · &nbsp; SƠN LÔI</div></div><div class="intro"><label>SA BÀN CHIẾN THUẬT &nbsp; / &nbsp; 3D</label><h1>HỎA TUYẾN<br><em>132</em></h1><div id="launch"></div></div>'
 document.body.append(home)
 const launch=$('#launch')
 button(launch,'Bắt đầu ván mới',newGame)
 if(localStorage.getItem('ht132'))button(launch,'Tiếp tục ván đã lưu',restoreGame)
 button(launch,'Huấn luyện',()=>teach(0))
 button(launch,'Thư viện 3D',()=>location.assign('/gallery'))
 button(launch,'Cài đặt',settings)
 if(!location.search.includes('play'))document.body.classList.add('home')
}
