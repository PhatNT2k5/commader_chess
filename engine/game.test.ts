import {it,expect} from 'vitest'
import {start,zone,threats,legal,pos,label,play,preview,outcome,type State} from './game.ts'
import {rules,type Kind} from './rules.config.ts'
const setup=(extra:string)=>start(false,'c1:K k12:k c2:H j12:h '+extra)
const moves=(g:State,a:string,z:string,i=-1)=>[...legal(g,pos(a),i)].filter(m=>m.z===pos(z))
const can=(g:State,a:string,z:string,i=-1)=>moves(g,a,z,i).length>0
const one=(g:State,a:string,z:string,i=-1)=>moves(g,a,z,i)[0]
it('38 vị trí',()=>{
 const g=start()
 expect(g.b.flat()).toHaveLength(38)
 for(const [k,v] of Object.entries(rules))for(const at of v[5].split(' ')){
  expect(g.b[pos(at)]).toEqual([{k,s:0}])
  expect(g.b[pos(at[0]+(13-Number(at.slice(1))))]).toEqual([{k,s:1}])
 }
 expect(threats(g.b,0)).toEqual([])
 for(let i=0;i<132;i++)expect(pos(label(i))).toBe(i)
})
for(const k of Object.keys(rules) as Kind[])it('tầm và hướng '+k,()=>{
 const a=k==='S'?'b4':'f4'
 const base=k==='K'?'k12:k j12:h ':'c1:K k12:k c2:H j12:h '
 const test=(z:string,target='')=>can(start(false,base+a+':'+k+(target?' '+z+':'+target:'')),a,z)
 for(let d=1;d<=5;d++){
  const z=a[0]+(4+d)
  expect(test(z)).toBe(d<=rules[k][1])
  expect(test(z,k==='S'?'s':'i')).toBe(d<=rules[k][2])
 }
 expect(test(k==='S'?'c5':'g5')).toBe(rules[k][3])
 if(k!=='S')expect(test('h6')).toBe('FP'.includes(k))
 if(k!=='S')expect(test('h5')).toBe(false)
 if(rules[k][1]>=2){
  const g=start(false,base+a+':'+k+' '+a[0]+'5:'+(k==='S'?'s':'i'))
  expect(can(g,a,a[0]+'6')).toBe(k==='F')
  g.b[pos(a[0]+'6')]=[{s:1,k:k==='S'?'S':'I'}]
  expect(can(g,a,a[0]+'6')).toBe('FP'.includes(k))
 }
})
it('ngầm và bờ',()=>{
 for(const k of 'PARITDE')for(const f of 'fgh'){
  const a=f+6,z=f+7
  expect(can(setup(a+':'+k),a,z)).toBe(f!=='g'||!'PAR'.includes(k))
  expect(can(setup(a+':'+k+' '+z+':i'),a,z)).toBe(true)
 }
 expect(can(setup('c5:T'),'c5','b5')).toBe(false)
 expect(can(setup('c5:F'),'c5','a5')).toBe(false)
 expect(can(setup('c5:S'),'c5','d6')).toBe(true)
 expect(can(setup('c5:S'),'c5','d5')).toBe(false)
 expect(can(setup('c5:S c6:I'),'c5','c7')).toBe(true)
 expect(can(setup('c5:T c6:s'),'c5','c7')).toBe(true)
})
it('bắn tại chỗ, thay chỗ, ném bom',()=>{
 for(const [a,z,k,v,stay] of [['c5','a5','T','s',true],['d5','c5','T','s',false],['b5','e5','S','i',true],['b5','c5','S','i',false],['d5','b5','F','s',true]] as const)
  expect(one(setup(a+':'+k+' '+z+':'+v),a,z).stay).toBe(stay)
 expect(can(setup('b5:S f5:i'),'b5','f5')).toBe(false)
 expect(moves(setup('d5:F f5:i'),'d5','f5').map(m=>m.stay)).toEqual([false,true])
 expect(moves(setup('d5:F f5:f'),'d5','f5')).toHaveLength(1)
})
it('phòng không và thoát vùng',()=>{
 const fly=(t:string)=>one(setup('d5:F '+t),'d5','h5')
 expect(fly('h6:a')).toMatchObject({crash:true,hit:false})
 expect(fly('h6:a h5:i')).toMatchObject({crash:true,hit:true})
 expect(fly('f6:a h5:i')).toMatchObject({crash:true,hit:false})
 expect(fly('h6:a h4:a h5:i')).toMatchObject({crash:true,hit:false})
 expect(fly('d6:a')).toMatchObject({crash:false})
 expect(fly('h7:r')).toMatchObject({crash:true})
 expect(fly('h8:r')).toMatchObject({crash:false})
 const g=setup('d5:F d6:a g5:T')
 expect(play(g,[one(g,'g5','g6')]).state.b[pos('d5')]).toEqual([])
 expect(play(g,[one(g,'d5','h5')]).state.b[pos('h5')][0].k).toBe('F')
 g.b[pos('d5')][0].h=true
 expect(play(g,[one(g,'g5','g6')]).state.b[pos('d5')]).toHaveLength(1)
 g.b[pos('d6')][0].h=true
 expect(zone(g.b,pos('d8'),1)).toHaveLength(1)
})
it('chở, triển khai, mất cả chồng',()=>{
 for(const [k,u,ok] of [['T','I',true],['T','T',false],['S','F',true],['SF','F',false],['F','T',true],['FT','T',false],['E','P',true],['E','D',false],['H','D',false],['TI','D',false],['SID','T',false]] as const)
  expect(can(setup('c6:'+k+' d6:'+u),'d6','c6')).toBe(ok)
 const g=setup('f5:TI'),a=one(g,'f5','g5',1)
 const partial=preview(g,[a])
 const b=one(partial.state,'f5','f6',0)
 expect(play(g,[a,b]).state.b[pos('f5')]).toEqual([])
 expect(()=>play(g,[a,a])).toThrow()
 expect(g.b[pos('f5')]).toHaveLength(2)
 const h=setup('e6:EP')
 expect(can(h,'e6','e7')).toBe(true)
 expect(can(h,'e6','f6')).toBe(false)
 const q=setup('f5:T f6:ti')
 expect(play(q,[one(q,'f5','f6')]).state.lost[1]).toBe('TI')
})
it('đối mặt, trú ẩn và chiếu',()=>{
 expect(can(start(false,'g1:K g5:T g12:k'),'g5','h5')).toBe(false)
 expect(can(start(false,'g1:TK g5:T g12:k'),'g5','h5')).toBe(true)
 for(const k of 'IDARTPF')expect(threats(start(false,'g5:hk g4:'+k+' c1:K').b,1).length).toBe('IDAR'.includes(k)?0:1)
 const g=start(false,'g1:K g3:t c3:I k12:k')
 expect(can(g,'c3','c4')).toBe(false)
 expect(can(g,'g1','h1')).toBe(true)
 expect(can(start(false,'g1:K g2:H k12:k'),'g1','g2')).toBe(true)
})
it('anh hùng và hoàn tác',()=>{
 const g=setup('i10:T'),r=play(g,[one(g,'i10','k10')])
 expect(r.state.b[pos('k10')][0].h).toBe(true)
 expect(r.events.map(e=>e.type)).toContain('CHECK')
 expect(r.undo()).toBe(g)
 expect(g.b[pos('i10')][0].h).toBeUndefined()
 const h=start(false,'c1:K e2:H k12:k')
 const q=play(h,[one(h,'c1','d1')]).state
 q.turn=0
 expect(can(q,'e2','f3')).toBe(true)
 expect(can(q,'e2','g4')).toBe(false)
})
it('chiếu hết hoặc bí',()=>{
 expect(outcome(start(false,'c1:K k12:k d3:t e2:t c3:t e1:i'))).toContain('Chiếu hết')
 expect(outcome(start(false,'c1:K k12:k d3:t e2:t c3:i e1:i'))).toContain('Hết nước')
})
it('mục tiêu và hòa',()=>{
 const g=start(true)
 for(const loss of ['SS','FF','IITTPP']){
  g.lost[0]=loss.slice(1);expect(outcome(g)).toBe('')
  g.lost[0]=loss;expect(outcome(g)).toContain('thắng')
 }
 g.tactical=false;g.quiet=99;expect(outcome(g)).toBe('')
 g.quiet++;expect(outcome(g)).toContain('50')
 g.quiet=0;g.history.push(g.history[0]);expect(outcome(g)).toBe('')
 g.history.push(g.history[0]);expect(outcome(g)).toContain('Lặp')
})


it('cảnh báo khi vẫn trong vùng sau một bước và bỏ qua nguồn đã bị diệt',()=>{
 const g=setup('d5:F d6:r')
 expect(one(g,'d5','e5')).toMatchObject({crash:true,aa:pos('d6')})
 expect(one(g,'d5','h5').crash).toBe(false)
 expect(moves(g,'d5','d6').every(m=>!m.crash)).toBe(true)
 expect(play(g,[one(g,'d5','d6')]).state.b[pos('d6')][0].k).toBe('F')
})
it('tự mất máy bay thứ hai kết thúc chiến thuật',()=>{
 const g=setup('d5:F h6:a')
 g.tactical=true;g.lost[0]='F'
 const r=play(g,[one(g,'d5','h5')])
 expect(r.state.result).toContain('Thanh Triều thắng')
 expect(r.events.find(e=>e.type==='INTERCEPT')?.aa).toBe(pos('h6'))
})
it('báo vị trí đánh chặn trước đích và giữ mục tiêu',()=>{
 const g=setup('d5:F f6:a h5:i')
 const r=play(g,[one(g,'d5','h5')])
 expect(r.state.b[pos('h5')][0].k).toBe('I')
 expect(r.events.some(e=>e.type==='HIT')).toBe(false)
 expect(r.events.find(e=>e.type==='INTERCEPT')?.at).toBe(pos('g5'))
})
