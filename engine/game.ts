import {config as c,cargo,rules,type Kind} from './rules.config.ts'
export type Side=0|1
export type Unit={k:Kind,s:Side,h?:boolean}
export type Board=Unit[][]
export type State={b:Board,turn:Side,tactical:boolean,quiet:number,history:string[],lost:[string,string],result:string}
export type Move={a:number,z:number,i:number,stay:boolean,crash:boolean,hit:boolean,board:boolean,aa?:number,impact?:number}
export type Event={type:'MOVE'|'FIRE'|'HIT'|'DESTROY'|'BOARD'|'DEPLOY'|'INTERCEPT'|'PROMOTE'|'CHECK'|'GAME_OVER',at:number,from?:number,aa?:number,unit?:Unit}
export const sides=['Sơn Lôi','Thanh Triều']
export const x=(a:number)=>a%11,y=(a:number)=>Math.floor(a/11)
export const pos=(s:string)=>s.charCodeAt(0)-97+11*(Number(s.slice(1))-1)
export const label=(a:number)=>String.fromCharCode(x(a)+97)+(y(a)+1)
export const water=(a:number)=>x(a)<3||x(a)<5&&[5,6].includes(y(a))
const other=(s:Side):Side=>s===0?1:0
const key=(g:State)=>g.turn+'|'+g.b.map(t=>t.map(u=>u.s+u.k+(u.h?'*':'')).join('')).join('/')
export function start(tactical=false,setup?:string){
 const g:State={b:Array.from({length:132},()=>[]),turn:0,tactical,quiet:0,history:[],lost:['',''],result:''}
 if(setup)for(const t of setup.split(' ')){
  const [at,units]=t.split(':')
  for(const k of units)g.b[pos(at)].push({k:k.toUpperCase() as Kind,s:k===k.toUpperCase()?0:1})
 }else for(const k of Object.keys(rules) as Kind[])for(const at of rules[k][5].split(' ')){
   const a=pos(at)
   g.b[a].push({k,s:0})
   g.b[121-y(a)*11+x(a)].push({k,s:1})
 }
 g.history=[key(g)]
 return g
}
export function zone(b:Board,a:number,s:Side){
 const ids:number[]=[]
 for(let j=0;j<132;j++){
  const u=b[j][0]
  if(!u||u.s!==s||!'ARS'.includes(u.k))continue
  const r=(u.k==='R'?2:1)+Number(!!u.h)
  if((x(j)-x(a))**2+(y(j)-y(a))**2<=r*r)ids.push(j)
 }
 return ids
}
function fits(t:Unit[],u:Unit){
 const k=t[0].k
 if(!cargo[k]?.includes(u.k)||t.length>('SF'.includes(k)?2:1))return false
 return !(k==='S'&&u.k==='F'&&t.some(v=>v.k==='F')||k==='F'&&u.k==='T'&&t.some(v=>v.k==='T'))
}
function ray(a:number,z:number){
 const dx=x(z)-x(a),dy=y(z)-y(a)
 if(dx&&dy&&Math.abs(dx)!==Math.abs(dy)||a===z)return
 return {d:Math.max(Math.abs(dx),Math.abs(dy)),step:Math.sign(dx)+11*Math.sign(dy),diag:!!(dx&&dy)}
}
function attempt(b:Board,a:number,z:number,i:number):Move[]{
 const u=b[a][Math.max(i,0)],{s,k,h}=u,t=b[z],v=t[0],board=v?.s===s,eat=!!v&&!board
 const line=ray(a,z)
 if(!line)return []
 const {d,step,diag}=line
 const bonus=Number(!!h)
 let limit=rules[k][eat?2:1]+bonus
 if(diag&&!rules[k][3]&&!h)return []
 if(diag&&k==='R')limit=1+bonus
 if(k==='K'&&eat)limit=1
 if(k==='S'&&eat&&v.k!=='S')limit=c.shipInlandRange+bonus
 if(d>limit)return []
 if(board&&((i<0&&b[a].length>1)||!fits(t,u)||v.k==='E'&&!c.escortRows.includes(y(z))))return []
 if(eat&&v.k==='H'&&t.length>1&&c.protectedFrom.includes(k))return []
 if(k==='S'&&!water(z)&&!eat)return []
 if(x(z)<2&&!(k==='S'||eat&&v.k==='S'||board&&v.k==='S'&&k==='F'))return []
 if(i<0&&k==='E'&&b[a].length>1&&!(x(a)===x(z)&&y(a)+y(z)===11&&d===1))return []
 let active=-1,crash=false,hit=eat,impact=z
 const ignored=k==='F'&&!h?zone(b,a,other(s)):[]
 for(let n=1;n<=d;n++){
  const p=a+n*step,w=b[p][0]
  if(k==='S'&&water(z)&&!water(p))return []
  if(n<d&&w&&k!=='F'&&!(eat&&k==='P')&&(k==='S')===(w.k==='S'))return []
  if(!eat&&c.heavy.includes(k)&&(y(p)<6)!==(y(p-step)<6)&&(!c.fords.includes(x(p))||diag&&!c.diagonalFord))return []
  if(k==='F'&&!h){
   const cover=zone(b,p,other(s)).filter(j=>!ignored.includes(j))
   if(cover.length>1||active>=0&&!cover.includes(active)){active=active<0?cover[0]:active;impact=p;crash=true;hit=false;break}
   if(cover.length){active=cover[0];crash=true;if(!eat){impact=p;break}}
  }
 }
 const stay=eat&&(k==='S'?!water(z):x(z)<2)
 const m:Move={a,z,i,stay,crash,hit,board}
 if(crash)return [{...m,impact,aa:active}]
 if(k!=='F'||h||board)return [m]
 // A destroyed battery can no longer cover the landing point.
 const surviving=ignored.filter(j=>!eat||j!==z)
 function landing(returning:boolean){
  const at=returning?a:z
  const aa=surviving.find(j=>zone(b,at,other(s)).includes(j))
  return aa===undefined?{...m,stay:returning}:{...m,stay:returning,crash:true,aa,impact:at}
 }
 if(eat&&!stay&&v.k!=='F')return [landing(false),landing(true)]
 return [landing(stay)]
}
export function threats(b:Board,s:Side){
 const king=b.findIndex(t=>t.some(u=>u.s===s&&u.k==='K'))
 const out:number[]=[]
 if(king<0)return out
 for(let a=0;a<132;a++){
  if(!b[a].length||b[a][0].s===s||!ray(a,king))continue
  if(b[a].some((_,i)=>attempt(b,a,king,i).some(m=>m.hit)))out.push(a)
 }
 return out
}
function facing(b:Board){
 const a=b.findIndex(t=>t[0]?.k==='K'),z=b.findLastIndex(t=>t[0]?.k==='K')
 const l=ray(a,z)
 if(!l||l.diag)return false
 for(let p=a+l.step;p!==z;p+=l.step)if(b[p].length)return false
 return true
}
function allowed(t:Unit[],p:number){
 if(!t.length)return true
 const k=t[0].k
 return (k==='S'?water(p):x(p)>=2)&&t.slice(1).every((u,j)=>fits(t.slice(0,j+1),u))
}
function apply(b:Board,m:Move,events:Event[]=[]){
 const {a,z,i,hit,board,crash,stay}=m,B=b.slice()
 const movers=i<0?b[a]:[b[a][i]]
 if(i>=0)events.push({type:'DEPLOY',at:a,unit:movers[0]})
 if(hit)events.push({type:'FIRE',from:a,at:z,unit:movers[0]})
 if(hit){B[z]=[];events.push({type:'HIT',at:z},{type:'DESTROY',at:z})}
 if(!stay||crash)B[a]=i<0?[]:b[a].filter((_,j)=>j!==i)
 if(crash)events.push({type:'INTERCEPT',at:m.impact??z,from:a,aa:m.aa,unit:movers[0]},{type:'DESTROY',at:a})
 else if(!stay){
  B[z]=B[z].concat(movers)
  events.push({type:board?'BOARD':'MOVE',at:z,from:a,unit:movers[0]})
 }
 return B
}
function expire(b:Board,s:Side,events?:Event[]){
 for(let p=0;p<132;p++){
  const u=b[p][0]
  if(u?.s===s&&u.k==='F'&&!u.h&&zone(b,p,other(s)).length){
   const aa=zone(b,p,other(s))[0]
   b[p]=[]
   events?.push({type:'INTERCEPT',at:p,from:p,unit:u,aa},{type:'DESTROY',at:p})
  }
 }
}
const safe=(b:Board,s:Side)=>b.some(t=>t.some(u=>u.k==='K'&&u.s===s))&&!facing(b)&&!threats(b,s).length
export function* legal(g:State,source?:number,index?:number,used:Unit[]=[]):Generator<Move>{
 if(g.result)return
 for(let a=source??0;a<(source===undefined?132:source+1);a++){
  const t=g.b[a]
  if(t[0]?.s!==g.turn)continue
  for(const i of index===undefined?(t.length>1?[-1,...t.keys()]:[-1]):[index]){
   if(!t[Math.max(0,i)]||used.includes(t[Math.max(0,i)]))continue
   for(const step of [1,-1,11,-11,10,-10,12,-12]){
    for(let n=1;n<=rules[t[Math.max(i,0)].k][1]+1;n++){
     const z=a+n*step
     if(z<0||z>=132||Math.abs(x(z)-x(z-step))>1)break
     if(g.b[z].some(u=>u.k==='K'&&u.s!==g.turn))continue
     for(const m of attempt(g.b,a,z,i)){
      const b=apply(g.b,m)
      if(!allowed(b[a],a))continue
      expire(b,g.turn)
      if(m.hit){
       const enemy=other(g.turn)
       let count=0,last=-1,slot=-1
       for(let j=0;j<132&&count<=2;j++)if(b[j][0]?.s===enemy){
        count+=b[j].length
        const k=b[j].findIndex(u=>u.k!=='K')
        if(k>=0){last=j;slot=k}
       }
       if(count===2&&last>=0){
        b[last]=b[last].slice()
        b[last][slot]={...b[last][slot],h:true}
       }
      }
      if(safe(b,g.turn))yield m
     }
    }
   }
  }
 }
}
export function preview(g:State,actions:Move[],events:Event[]=[]){
 let b=g.b
 const used:Unit[]=[]
 for(const m of actions){
  if(used.length&&(m.i<0||actions[0].i<0||m.a!==actions[0].a))throw Error('Sai chồng')
  const valid=[...legal({...g,b},m.a,m.i,used)].find(v=>Object.keys(v).every(k=>v[k as keyof Move]===m[k as keyof Move]))
  if(!valid)throw Error('Nước không hợp lệ')
  used.push(b[m.a][Math.max(m.i,0)])
  b=apply(b,m,events)
 }
 return {state:{...g,b},used}
}
export function outcome(g:State){
 const winner=other(g.turn)
 if(legal(g).next().done)return threats(g.b,g.turn).length?sides[winner]+' thắng · Chiếu hết':'Hòa · Hết nước'
 if(g.tactical)for(const loser of [g.turn,winner]){
  if(c.objectives.some(goal=>[...new Set(goal)].every(k=>g.lost[loser].split(k).length>=3)))return sides[other(loser)]+' thắng · Đạt mục tiêu'
 }
 if(g.quiet>=c.quiet)return 'Hòa · 50 nước mỗi bên'
 if(g.history.filter(k=>k===g.history.at(-1)).length>=c.repetitions)return 'Hòa · Lặp thế'
 return ''
}
export function play(g:State,actions:Move[]){
 if(!actions.length)throw Error('Thiếu nước')
 const events:Event[]=[]
 const {state:q}=preview(g,actions,events)
 const b=q.b
 expire(b,g.turn,events)
 const alive=new Set(b.flat())
 q.lost=[...g.lost]
 for(const u of g.b.flat())if(!alive.has(u))q.lost[u.s]+=u.k
 q.turn=other(g.turn)
 q.quiet=alive.size===g.b.flat().length?g.quiet+1:0
 function promote(a:number,i:number){
  if(!b[a][i].h){
   b[a]=b[a].slice()
   b[a][i]={...b[a][i],h:true}
   events.push({type:'PROMOTE',at:a})
  }
 }
 for(const s of [0,1] as const)if([...alive].filter(u=>u.s===s).length===2)
  b.forEach((t,a)=>t.forEach((u,i)=>{if(u.s===s&&u.k!=='K')promote(a,i)}))
 const king=b.findIndex(t=>t.some(u=>u.s===q.turn&&u.k==='K'))
 for(const a of threats(b,q.turn)){
  b[a].forEach((_,i)=>{if(attempt(b,a,king,i).some(m=>m.hit))promote(a,i)})
  events.push({type:'CHECK',at:a})
 }
 q.history=g.history.concat(key(q))
 q.result=outcome(q)
 if(q.result)events.push({type:'GAME_OVER',at:king})
 return {state:q,events,undo:()=>g}
}
