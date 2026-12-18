import * as T from 'three'
import {surf, road, height, fbm, woodTexture, labelTexture, tableTexture} from './textures.ts'

const FRAME = .62, FRAME_TOP = .1, FRAME_BOTTOM = -.42

function roundedRect(shape: T.Shape | T.Path, w: number, h: number, r: number) {
  shape.moveTo(-w / 2 + r, -h / 2)
  shape.lineTo(w / 2 - r, -h / 2); shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r)
  shape.lineTo(w / 2, h / 2 - r); shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2)
  shape.lineTo(-w / 2 + r, h / 2); shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r)
  shape.lineTo(-w / 2, -h / 2 + r); shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2)
}

/** Walnut frame with brass trim and engraved coordinates, plus the table it rests on. */
export function frame(scene: T.Scene) {
  const W = 11 + FRAME * 2, H = 12 + FRAME * 2
  const shape = new T.Shape(); roundedRect(shape, W, H, .22)
  const hole = new T.Path(); roundedRect(hole, 11.02, 12.02, .02); shape.holes.push(hole)
  const depth = FRAME_TOP - FRAME_BOTTOM
  const geo = new T.ExtrudeGeometry(shape, {depth, bevelEnabled: true, bevelThickness: .035, bevelSize: .04, bevelSegments: 3, curveSegments: 6})
  geo.rotateX(-Math.PI / 2); geo.translate(0, FRAME_BOTTOM, 0)
  const wood = woodTexture(); wood.repeat.set(.35, .35)
  const body = new T.Mesh(geo, new T.MeshStandardMaterial({map: wood, roughness: .55, metalness: .05, color: 0xd9c2a8}))
  body.castShadow = body.receiveShadow = true
  scene.add(body)
  const brass = new T.MeshStandardMaterial({color: 0xc99a4a, metalness: .85, roughness: .32})
  // Inner brass inlay.
  const inlay = new T.Shape(); roundedRect(inlay, 11.32, 12.32, .06)
  const inlayHole = new T.Path(); roundedRect(inlayHole, 11.2, 12.2, .04); inlay.holes.push(inlayHole)
  const line = new T.Mesh(new T.ExtrudeGeometry(inlay, {depth: .006, bevelEnabled: false}).rotateX(-Math.PI / 2), brass)
  line.position.y = FRAME_TOP + .036; scene.add(line)
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cap = new T.Mesh(new T.CylinderGeometry(.16, .18, .05, 24), brass)
    cap.position.set(sx * (W / 2 - .3), FRAME_TOP + .05, sz * (H / 2 - .3)); cap.castShadow = true; scene.add(cap)
    const stud = new T.Mesh(new T.SphereGeometry(.07, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), brass)
    stud.position.copy(cap.position); stud.position.y += .02; scene.add(stud)
  }
  const letters = 'abcdefghijk'.split(''), numbers = Array.from({length: 12}, (_, i) => String(12 - i))
  const strip = (tex: T.Texture, w: number, h: number, x: number, z: number) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({map: tex, transparent: true, metalness: .6, roughness: .35, depthWrite: false}))
    m.position.set(x, FRAME_TOP + .04, z); scene.add(m)
  }
  const across = labelTexture(letters, false), down = labelTexture(numbers, true)
  const edge = 5.5 + FRAME / 2 + .03
  strip(across, 11, FRAME, 0, 6 + FRAME / 2 + .03)
  strip(across, 11, FRAME, 0, -6 - FRAME / 2 - .03)
  strip(down, FRAME, 12, -edge, 0)
  strip(down, FRAME, 12, edge, 0)
  // Underside so the semi-transparent sea never shows the table through it.
  const floor = new T.Mesh(new T.BoxGeometry(11.05, .05, 12.05), new T.MeshStandardMaterial({color: 0x1c2a28}))
  floor.position.y = -.25; scene.add(floor)
  const table = new T.Mesh(new T.PlaneGeometry(70, 70).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({map: tableTexture(), roughness: .92}))
  table.position.y = FRAME_BOTTOM - .04; table.receiveShadow = true
  scene.add(table)
}

/** Seeded random so the scenery is stable between visits. */
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
}

export function land(scene: T.Scene, texture: T.Texture) {
  const geo = new T.PlaneGeometry(11, 12, 220, 240); geo.rotateX(-Math.PI / 2)
  const v = geo.attributes.position
  for (let i = 0; i < v.count; i++) v.setY(i, height(v.getX(i), v.getZ(i)))
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({map: texture, roughness: .93, metalness: 0}))
  mesh.receiveShadow = true
  scene.add(mesh)
}

/** Trees, shrubs, rocks and two plank bridges across the fords. */
export function props(scene: T.Scene) {
  const rand = rng(132)
  const spots: {x: number, z: number, s: number, kind: number}[] = []
  for (let n = 0; n < 2600 && spots.length < 420; n++) {
    const x = rand() * 11 - 5.5, z = rand() * 12 - 6
    const s = surf(x, z)
    if (s < .28 || road(x, z) < .2) continue
    const gx = x - Math.round(x), gz = z - Math.floor(z) - .5
    if (Math.hypot(gx, gz) < .46) continue
    // Keep the outer cells along the frame free so trees never clip it.
    if (Math.abs(x) > 5.38 || Math.abs(z) > 5.88) continue
    const density = fbm(x * .7 + 11, z * .7, 3)
    if (rand() > density * 1.6 - .25) continue
    spots.push({x, z, s: .7 + rand() * .6, kind: rand() < .45 ? 0 : rand() < .7 ? 1 : 2})
  }
  const trunkGeo = new T.CylinderGeometry(.012, .018, .08, 5).translate(0, .04, 0)
  const pineGeo = new T.ConeGeometry(.075, .2, 6).translate(0, .16, 0)
  const pineTop = new T.ConeGeometry(.055, .14, 6).translate(0, .25, 0)
  const roundGeo = new T.IcosahedronGeometry(.08, 0).translate(0, .14, 0)
  const bushGeo = new T.IcosahedronGeometry(.055, 0).scale(1, .7, 1).translate(0, .03, 0)
  const leafMat = new T.MeshStandardMaterial({color: 0xffffff, roughness: .85, flatShading: true})
  const make = (geo: T.BufferGeometry, mat: T.Material, count: number) => {
    const m = new T.InstancedMesh(geo, mat, Math.max(1, count))
    m.castShadow = true; m.receiveShadow = true; m.count = 0; scene.add(m); return m
  }
  const trees = spots.filter(s => s.kind < 2), bushes = spots.filter(s => s.kind === 2)
  const trunks = make(trunkGeo, new T.MeshStandardMaterial({color: 0x5a3d26, roughness: .9}), trees.length)
  const pines = make(pineGeo, leafMat, trees.length), tops = make(pineTop, leafMat, trees.length)
  const rounds = make(roundGeo, leafMat, trees.length), shrubs = make(bushGeo, leafMat, bushes.length)
  const m = new T.Matrix4(), q = new T.Quaternion(), c = new T.Color()
  const put = (mesh: T.InstancedMesh, x: number, z: number, s: number, color?: number) => {
    q.setFromAxisAngle(new T.Vector3(0, 1, 0), rand() * Math.PI * 2)
    m.compose(new T.Vector3(x, height(x, z) - .005, z), q, new T.Vector3(s, s * (.85 + rand() * .3), s))
    mesh.setMatrixAt(mesh.count, m)
    if (color !== undefined) mesh.setColorAt(mesh.count, c.set(color).offsetHSL((rand() - .5) * .04, 0, (rand() - .5) * .08))
    mesh.count++
  }
  for (const t of trees) {
    put(trunks, t.x, t.z, t.s)
    if (t.kind === 0) { put(pines, t.x, t.z, t.s, 0x3f5f2e); put(tops, t.x, t.z, t.s, 0x4b6d33) }
    else put(rounds, t.x, t.z, t.s, 0x5f7f35)
  }
  for (const b of bushes) put(shrubs, b.x, b.z, b.s, 0x5a7432)
  for (const mesh of [pines, tops, rounds, shrubs]) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  // Shore rocks.
  const rocks = make(new T.DodecahedronGeometry(.045, 0), new T.MeshStandardMaterial({color: 0x8c8676, roughness: .95, flatShading: true}), 90)
  for (let n = 0; n < 1500 && rocks.count < 90; n++) {
    const x = rand() * 11 - 5.5, z = rand() * 12 - 6, s = surf(x, z)
    if (s < -.02 || s > .07) continue
    const gx = x - Math.round(x), gz = z - Math.floor(z) - .5
    if (Math.hypot(gx, gz) < .42) continue
    q.setFromEuler(new T.Euler(rand() * 3, rand() * 3, rand() * 3))
    const k = .5 + rand() * .9
    m.compose(new T.Vector3(x, height(x, z) + .005, z), q, new T.Vector3(k * 1.3, k * .7, k))
    rocks.setMatrixAt(rocks.count++, m)
  }
  // Plank bridges at the two fords (board x = 0 and x = 2).
  const wood = new T.MeshStandardMaterial({color: 0x8a6440, roughness: .85})
  const dark = new T.MeshStandardMaterial({color: 0x4b3523, roughness: .9})
  for (const bx of [0, 2]) {
    const bridge = new T.Group(); bridge.position.set(bx, 0, 0)
    const planks = new T.InstancedMesh(new T.BoxGeometry(.5, .025, .07), wood, 9)
    for (let i = 0; i < 9; i++) {
      q.setFromAxisAngle(new T.Vector3(0, 1, 0), (rand() - .5) * .05)
      m.compose(new T.Vector3((rand() - .5) * .02, .045 + Math.sin(i / 8 * Math.PI) * .015, -.32 + i * .08), q, new T.Vector3(1, 1, 1))
      planks.setMatrixAt(i, m)
    }
    planks.castShadow = planks.receiveShadow = true
    bridge.add(planks)
    for (const s of [-1, 1]) {
      const rail = new T.Mesh(new T.BoxGeometry(.03, .03, .74), dark)
      rail.position.set(s * .24, .1, 0); rail.castShadow = true; bridge.add(rail)
      for (const z of [-.33, -.11, .11, .33]) {
        const post = new T.Mesh(new T.CylinderGeometry(.018, .02, .22, 6), dark)
        post.position.set(s * .24, .02, z); post.castShadow = true; bridge.add(post)
      }
    }
    scene.add(bridge)
  }
}
