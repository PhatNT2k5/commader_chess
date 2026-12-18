import * as T from 'three'
import {markTexture, type MarkKind} from './textures.ts'

type Spec = {tex: MarkKind, color: T.Color, size: number, opacity: number, pulse: number, spin: number}
const spec = (tex: MarkKind, color: [number, number, number], size: number, opacity = 1, pulse = 0, spin = 0): Spec =>
  ({tex, color: new T.Color(...color), size, opacity, pulse, spin})
const SPECS = {
  zone0: spec('zone', [1, .45, .12], .98, .42),
  zone1: spec('zone', [.1, .85, 1], .98, .42),
  recent: spec('recent', [1.6, 1.4, .7], .98, .55),
  hover: spec('hover', [1.6, 1.6, 1.5], .98, .8),
  move: spec('move', [2.2, 1.8, .9], .8, 1, .08),
  board: spec('board', [.5, 2.4, 1.2], .9, .95, .06),
  hit: spec('hit', [3, .45, .25], 1.04, .95, .07, .6),
  fire: spec('fire', [3, 1.1, .3], 1.04, .95, .06, -.5),
  crash: spec('crash', [3, .35, .25], .9, .95, .1),
  select: spec('select', [2.6, 1.9, .6], 1.08, 1, .03, .9),
  check: spec('check', [3.2, .35, .2], 1.1, .95, .14),
}
export type Mark = keyof typeof SPECS
export const MARKS = Object.keys(SPECS) as Mark[]

/** Instanced ground decals for legal moves, selection, check and AA coverage. */
export function markers(scene: T.Scene) {
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const layers = MARKS.map((name, i) => {
    const s = SPECS[name]
    const mat = new T.MeshBasicMaterial({map: markTexture(s.tex), color: s.color, transparent: true, opacity: s.opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 - i, polygonOffsetUnits: -2 - i})
    const mesh = new T.InstancedMesh(plane, mat, 132)
    mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 2 + i * .01
    scene.add(mesh)
    return {name, s, mesh, spots: [] as T.Vector3[]}
  })
  const m = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3()
  function draw(time: number) {
    for (const l of layers) {
      const pulse = 1 + l.s.pulse * Math.sin(time * 5)
      q.setFromAxisAngle(new T.Vector3(0, 1, 0), time * l.s.spin)
      l.spots.forEach((p, i) => {
        m.compose(p, q, v.setScalar(l.s.size * pulse))
        l.mesh.setMatrixAt(i, m)
      })
      l.mesh.count = l.spots.length
      l.mesh.instanceMatrix.needsUpdate = true
    }
  }
  return {
    set(list: {mark: Mark, at: T.Vector3}[]) {
      for (const l of layers) l.spots = []
      for (const {mark, at} of list) layers.find(l => l.name === mark)!.spots.push(at.clone())
      draw(performance.now() / 1000)
    },
    update(time: number) { draw(time) },
    visible(on: boolean) { for (const l of layers) l.mesh.visible = on },
  }
}
