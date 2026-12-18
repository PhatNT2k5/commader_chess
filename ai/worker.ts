import {think} from './search.ts'
self.onmessage=e=>self.postMessage(think(e.data.g,e.data.level))
