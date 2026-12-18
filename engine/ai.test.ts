import {expect,it} from 'vitest'
import {think} from '../ai/search.ts'
import {start,play} from './game.ts'
it('máy đưa nước hợp lệ',()=>{
 const g=start()
 const m=think(g,0)!
 expect(play(g,[m]).state.turn).toBe(1)
})
