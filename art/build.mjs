import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
if(fs.existsSync('.env.local'))process.loadEnvFile('.env.local')
const names=["tank","jet","command","infantry","engineer","militia","artillery","flak","rocket","ship","base"]
for(const name of names.filter(n=>process.argv.length===2||process.argv.slice(2).includes(n))){
 const r=spawnSync(process.env.BLENDER_PATH||'blender',['--background','--factory-startup','--python-exit-code','1','--python','art/blender/'+name+'.py'],{stdio:'inherit'})
 if(r.error)throw r.error
 if(r.status!==0)process.exit(1)
}
