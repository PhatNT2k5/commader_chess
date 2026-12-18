import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
export function stationary(root:T.Group,far=false){
 root.updateMatrixWorld(true)
 const batches=new Map<T.Material,T.BufferGeometry[]>()
 root.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  if(far){
   const extent=new T.Box3().setFromObject(o).getSize(new T.Vector3())
   if(Math.max(extent.x,extent.y,extent.z)<.053||o.name.startsWith('track_')&&Number(o.name.slice(7))%2)return
  }
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld)
  if(!batches.has(o.material))batches.set(o.material,[])
  batches.get(o.material)!.push(g)
 })
 const idle=new T.Group()
 batches.forEach((batch,mat)=>{
  const g=mergeGeometries(batch)
  const mesh=new T.Mesh(g,mat)
  mesh.castShadow=mesh.receiveShadow=true;idle.add(mesh)
  batch.forEach(b=>b.dispose())
 })
 idle.userData=root.userData
 return idle
}
