import {start,legal,play,threats,water,x} from '../engine/game.ts'
import assert from 'node:assert/strict'
let seed=132
const rand=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296
let moves=0
const results={}
for(let n=0;n<1000;n++){
 let g=start(n%2===0)
 while(!g.result){
  const list=[...legal(g)], captures=list.filter(m=>m.hit)
  const choices=captures.length&&rand()<.85?captures:list
  const m=choices[Math.floor(rand()*choices.length)]
  const before=JSON.stringify({...g,history:undefined}),length=g.history.length
  const {state,undo}=play(g,[m])
  assert.equal(JSON.stringify({...undo(),history:undefined}),before)
  assert.equal(undo().history.length,length)
  assert.equal(state.turn,1-g.turn)
  const units=state.b.flat()
  assert.equal(units.length+state.lost.join('').length,38)
  assert.equal(new Set(units).size,units.length)
  for(const s of [0,1])assert.equal(units.filter(u=>u.k==='K'&&u.s===s).length,1)
  assert(!threats(state.b,g.turn).length,'Lộ tư lệnh '+n+' '+moves)
  state.b.forEach((t,p)=>{
   assert(t.length<=3&&t.every(u=>u.s===t[0].s))
   if(t.length)assert(t[0].k==='S'?water(p):x(p)>=2)
  })
  g=state;moves++
 }
 results[g.result]=(results[g.result]||0)+1
 if(n%100===99)console.log(n+1,moves)
}
console.log(results)
