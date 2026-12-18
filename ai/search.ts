import {legal,play,zone,x,y,threats,type State,type Move} from '../engine/game.ts'
import {rules} from '../engine/rules.config.ts'
const value=(g:State,p:number)=>g.b[p].reduce((a,u)=>a+rules[u.k][4]+(u.h?11:0),0)
function evaluate(g:State){
 let score=0
 for(let p=0;p<132;p++){
  const u=g.b[p][0]
  if(!u)continue
  let n=value(g,p)
  if(u.k==='K')n-=threats(g.b,u.s).length*31
  if(u.k==='S')n+=x(p)<=2?4:1
  if(u.k==='F'&&!u.h)n-=zone(g.b,p,u.s?0:1).length*16
  if('ARS'.includes(u.k))n+=Math.max(0,4-Math.abs(5.5-y(p)))
  if([5,7].includes(x(p))&&[5,6].includes(y(p)))n+=5
  let guard=0,danger=0
  for(const d of [-11,11,-1,1,10,-10,12,-12]){
   const v=g.b[p+d]?.[0]
   if(!v||Math.abs(x(p)-x(p+d))>1||v.k==='H')continue
   if(v.s===u.s)guard++
   else danger++
  }
  if(danger&&!guard)n-=Math.min(n*.32,16)
  if(u.k==='K')n+=guard*2
  score+=u.s===g.turn?n:-n
 }
 return score
}
export function think(g:State,level:number){
 const end=performance.now()+[300,1000,2500,5000][level]-12
 const table=new Map<string,{score:number,d:number,best?:Move}>()
 const expired=Symbol()
 const order=(q:State,m:Move)=>Number(m.hit)*value(q,m.z)-Number(m.crash)*value(q,m.a)+Number(m.board)*.1
 let chosen=legal(g).next().value as Move|undefined
 function visit(q:State,d:number,a:number,b:number,ply:number):number{
  if(performance.now()>=end)throw expired
  if(q.result)return q.result.startsWith('Hòa')?0:-10000+ply
  const key=q.history.at(-1)+'/'+q.quiet
  const cached=table.get(key)
  if(cached&&cached.d>=d)return cached.score
  const inCheck=threats(q.b,q.turn).length>0
  let score=-Infinity,best:Move|undefined
  if(d<=0){
   score=evaluate(q)
   if(d<=-2||score>=b&&!inCheck)return score
   if(!inCheck)a=Math.max(a,score)
   else score=-Infinity
  }
  const list=[...legal(q)].filter(v=>d>0||v.hit||inCheck)
  const weight=(m:Move)=>cached?.best?.a===m.a&&cached.best.z===m.z?1000:order(q,m)
  list.sort((l,r)=>weight(r)-weight(l))
  const low=a
  for(const m of list){
   const n=-visit(play(q,[m]).state,d-1,-b,-a,ply+1)
   if(n>score){score=n;best=m;if(!ply&&d===1)chosen=m}
   a=Math.max(score,a)
   if(a>=b)return score
  }
  if(score>low)table.set(key,{score,d,best})
  if(!ply&&best)chosen=best
  return score
 }
 try{for(let d=1;d<=12;d++)if(visit(g,d,-Infinity,Infinity,0)>9900)break}
 catch(e){if(e!==expired)throw e}
 return chosen
}
