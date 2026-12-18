import './world.css'
import {stationary} from './merge.ts'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {stage, point, standing, STAND} from './terrain.ts'
import {effects, unlock} from './effects.ts'
import {choreographer, type Act} from './choreo.ts'
import {markers, type Mark} from './markers.ts'
import {sfx} from './audio.ts'
import {water, type State, type Event, type Unit} from '../engine/game.ts'
import {rules, type Kind} from '../engine/rules.config.ts'

const names: Record<Kind, string> = {T: 'tank', F: 'jet', K: 'command', I: 'infantry', E: 'engineer', D: 'militia', P: 'artillery', A: 'flak', R: 'rocket', S: 'ship', H: 'base'}
const keys = Object.keys(names) as Kind[]
const files = keys.flatMap(k => [names[k] + '0', names[k] + '1'])
/** Board models are drawn larger than in the source files so they read from a tilted camera. */
const UNIT_SCALE = 1.4

export async function createWorld(gallery = false) {
  const container = document.createElement('div'); container.id = 'world'
  const canvas = document.createElement('canvas'); container.append(canvas)
  const tools = document.createElement('nav'); container.append(tools)
  const status = document.createElement('output'); container.append(status)
  document.body.append(container)
  const view = stage(canvas, gallery)
  const {scene, renderer, camera, controls, reset, time, tick} = view
  let hovered = -1
  if (!gallery) {
    const map = document.querySelector<HTMLElement>('#map')!
    let dragged = false
    map.addEventListener('click', e => { if (dragged && e.detail) { e.stopPropagation(); dragged = false } }, true)
    map.addEventListener('wheel', e => { e.preventDefault(); canvas.dispatchEvent(new WheelEvent('wheel', {deltaY: e.deltaY, clientX: e.clientX, clientY: e.clientY})) }, {passive: false})
    let press: number[] | undefined
    map.addEventListener('pointerdown', e => { dragged = false; press = [e.clientX, e.clientY] })
    map.addEventListener('pointermove', e => {
      if (!press || !e.buttons) return
      const dx = e.clientX - press[0], dy = e.clientY - press[1]
      if (Math.abs(dx) + Math.abs(dy) < 4) return
      dragged = true
      const s = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
      s.theta -= dx * .009; s.phi = T.MathUtils.clamp(s.phi - dy * .009, .001, controls.maxPolarAngle)
      camera.position.setFromSpherical(s).add(controls.target); press = [e.clientX, e.clientY]
    })
    map.addEventListener('pointerup', () => { press = undefined })
    map.addEventListener('pointerover', e => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('button[data-p]')
      const p = el ? Number(el.dataset.p) : -1
      if (p !== hovered) { hovered = p; if (lastGame) refreshMarks() }
    })
    map.addEventListener('pointerleave', () => { hovered = -1; if (lastGame) refreshMarks() })
  }
  const fx = await effects(scene, camera, renderer)
  const choreo = choreographer(fx)
  const marks = markers(scene)
  if (gallery) fx.setScale(.55)
  const assets = new Map<string, T.Group>()
  const loader = new GLTFLoader()
  const progress = new Map<string, number>()
  await Promise.all(files.map(async f => {
    const gltf = await loader.loadAsync('/models/' + f + '.glb', e => {
      progress.set(f, e.loaded)
      status.textContent = 'Đã tải ' + Math.round([...progress.values()].reduce((a, b) => a + b, 0) / 1024) + ' KB'
    })
    const model = gltf.scene
    let tris = 0, texture = false
    model.traverse(o => {
      if (o instanceof T.Mesh) {
        o.castShadow = o.receiveShadow = true
        tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
        const mat = o.material as T.MeshStandardMaterial
        if (mat.name === 'faction') {
          texture = !!(mat.normalMap && mat.map && mat.roughnessMap && mat.metalnessMap && mat.aoMap)
          if (f.endsWith('1')) mat.color.setRGB(1, 1.2, 1.15)
          else mat.color.setRGB(1.05, 1.75, 1.25)
          mat.envMapIntensity = 1.2
        }
      }
    })
    const bounds = new T.Box3().setFromObject(model)
    const muzzle = model.getObjectByName('muzzle')
    const forward = f.startsWith('base') ? model.getObjectByName('door')!.position.z > 0 : !!muzzle && muzzle.getWorldPosition(new T.Vector3()).z > 0
    model.animations = gltf.animations
    model.userData = {kind: f.slice(0, -1), tris, texture, forward, width: bounds.max.x - bounds.min.x}
    assets.set(f, model)
    if (!gallery) {
      assets.set(f + 'Idle', stationary(model))
    }
  }))
  status.textContent = ''

  // Plinths: faction-coloured bases. Sơn Lôi is octagonal, Thanh Triều round.
  const plinths = [0, 1].map(s => {
    const seg = s ? 40 : 8
    const body = new T.InstancedMesh(new T.CylinderGeometry(.41, .45, .05, seg).translate(0, .025, 0), new T.MeshStandardMaterial({color: 0x1d2426, metalness: .6, roughness: .4}), 19)
    const top = new T.InstancedMesh(new T.CylinderGeometry(.43, .43, .014, seg, 1, true).translate(0, .046, 0), new T.MeshStandardMaterial({color: s ? 0x1fc9b4 : 0xff8a2a, emissive: s ? 0x0b6c62 : 0x8a3300, emissiveIntensity: .9, metalness: .4, roughness: .35}), 19)
    for (const m of [body, top]) { m.frustumCulled = false; m.receiveShadow = true; m.castShadow = true; m.count = 0; scene.add(m) }
    return {body, top, cells: [] as number[]}
  })
  const hide = new T.Matrix4().makeScale(0, 0, 0)
  function hidePlinth(p: number) {
    for (const pl of plinths) {
      const i = pl.cells.indexOf(p)
      if (i >= 0) { pl.body.setMatrixAt(i, hide); pl.top.setMatrixAt(i, hide); pl.body.instanceMatrix.needsUpdate = pl.top.instanceMatrix.needsUpdate = true }
    }
  }

  const models = new Map<number, T.Group>()
  let speed = 1, busy = false, day = 0, active = true, timeScale = 1
  const button = (title: string, fn: () => void) => {
    const b = document.createElement('button'); b.textContent = title; b.onclick = fn; tools.append(b); return b
  }
  button('Góc mặc định', () => reset()); button('Từ trên', () => reset(true))
  if (!gallery) button('Ký hiệu', () => document.body.classList.toggle('icons'))
  const clock = button('Chạng vạng', () => { day = (day + 1) % 3; time(day); document.body.dataset.time = String(day); clock.textContent = ['Chạng vạng', 'Bình minh', 'Đêm'][day] })
  const rate = button('1×', () => { speed = speed === 1 ? 2 : speed === 2 ? 0 : 1; rate.textContent = speed ? speed + '×' : 'Tắt phim' })
  const skip = button('Bỏ qua', () => fx.skip()); skip.hidden = true
  const clear = () => { for (const o of models.values()) scene.remove(o); models.clear() }
  function place(f: string, p: number, loc: T.Vector3, yaw: number) {
    const o = assets.get(f)!.clone(); o.position.copy(loc); o.rotation.y = yaw; o.userData.yaw = yaw
    if (!gallery) o.scale.setScalar(UNIT_SCALE)
    models.set(p, o); scene.add(o); return o
  }
  const file = (u: Unit) => names[u.k] + u.s
  const homeYaw = (u: Unit) => u.s ? 0 : Math.PI
  let nodes: HTMLElement[] = [], lastGame: State | undefined
  const groups = new Map<string, T.InstancedMesh[]>()
  function instance(id: string, src: T.Group, loc: T.Vector3, yaw: number) {
    if (!groups.has(id)) {
      groups.set(id, src.children.filter((o): o is T.Mesh => o instanceof T.Mesh).map(m => {
        const mesh = new T.InstancedMesh(m.geometry, m.material, 4)
        mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false
        scene.add(mesh); return mesh
      }))
    }
    const matrix = new T.Matrix4().compose(loc, new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw), new T.Vector3().setScalar(UNIT_SCALE))
    groups.get(id)!.forEach(o => { o.setMatrixAt(o.count++, matrix); o.instanceMatrix.needsUpdate = true })
  }
  function flush() { groups.forEach(batch => batch.forEach(o => { o.count = 0 })) }

  /** Rebuild the 3D marks from the DOM state main.ts just drew. */
  function refreshMarks() {
    const list: {mark: Mark, at: T.Vector3}[] = []
    const g = lastGame
    for (const el of nodes) {
      const p = Number(el.dataset.p)
      const occupied = !!g?.b[p]?.length
      const at = occupied ? point(p).setY(STAND + .006) : point(p).setY(water(p) ? .03 : .085)
      const c = el.classList
      if (c.contains('zone0')) list.push({mark: 'zone0', at})
      if (c.contains('zone1')) list.push({mark: 'zone1', at})
      if (c.contains('recent')) list.push({mark: 'recent', at})
      if (c.contains('selected')) list.push({mark: 'select', at})
      if (c.contains('check')) list.push({mark: 'check', at})
      const mark = el.dataset.mark as Mark | undefined
      if (mark) list.push({mark, at})
      if (p === hovered && !mark && !c.contains('selected')) list.push({mark: 'hover', at})
    }
    marks.set(list)
  }
  function sync(g: State) {
    lastGame = g; flush()
    clear()
    fx.clearScorch()
    g.history.slice(-3, -1).forEach(k => {
      const before = k.split('|')[1].split('/'), after = g.history[g.history.lastIndexOf(k) + 1]?.split('|')[1].split('/')
      if (!after) return
      let j = 0
      before.forEach((t, p) => {
        if (j >= 3 || !t || !after[p] || t[0] === after[p][0] || water(p)) return
        fx.scorch(point(p), .7); j++
      })
    })
    nodes = Array.from(document.querySelectorAll<HTMLElement>('#map button'))
    plinths.forEach(pl => { pl.body.count = pl.top.count = 0; pl.cells = [] })
    g.b.forEach((t, p) => {
      const u = t[0]
      if (!u) return
      const pl = plinths[u.s]
      const m = new T.Matrix4().makeTranslation(point(p).x, .06, point(p).z)
      pl.body.setMatrixAt(pl.body.count++, m); pl.top.setMatrixAt(pl.top.count++, m); pl.cells.push(p)
      pl.body.instanceMatrix.needsUpdate = pl.top.instanceMatrix.needsUpdate = true
      const id = file(u) + 'Idle'
      const o = place(id, p, standing(p), homeYaw(u))
      t.slice(1).forEach((passenger, i) => {
        const carried = assets.get(file(passenger) + 'Idle')!.clone()
        carried.userData.carried = true
        carried.scale.setScalar(u.k === 'S' ? .29 : .34)
        carried.position.set(i ? .052 : -.035, u.k === 'S' ? .15 : u.k === 'T' ? .31 : .24, i ? .15 : -.21)
        if (u.k === 'T') carried.position.z = 0
        o.add(carried)
      })
      if (t.length === 1) { instance(id, o, o.position, o.rotation.y); scene.remove(o) }
      nodes.find(n => n.dataset.p === String(p))?.classList.add('model')
    })
    refreshMarks()
  }
  /** Swap the merged idle model at `p` for the fully rigged one, carrying passengers across. */
  function rigged(g: State, p: number) {
    const old = models.get(p)
    if (!old || !g.b[p]?.[0]) return
    scene.remove(old)
    const o = place(file(g.b[p][0]), p, old.position, old.rotation.y)
    for (const c of [...old.children]) if (c.userData.carried) o.add(c)
    return o
  }
  async function show(g: State, events: Event[]) {
    if (!active || !speed) return
    busy = true; skip.hidden = false; container.classList.add('busy')
    marks.visible(false)
    const zoom = camera.zoom, oldTarget = controls.target.clone(), position = camera.position.clone()
    const close = localStorage.zoom !== '1' && events.some(e => e.type === 'PROMOTE' || e.type === 'GAME_OVER' && events.some(v => v.type === 'CHECK'))
    if (close) {
      const spot = point(events.find(e => e.type === 'MOVE' || e.type === 'HIT')?.at ?? events[0].at)
      camera.position.add(spot).sub(controls.target); controls.target.copy(spot); camera.zoom = 1.6; camera.updateProjectionMatrix()
    }
    flush(); models.forEach(o => scene.add(o))
    const seen = new Set<Unit>()
    try {
      for (const e of events) {
        if (e.from === undefined || !e.unit || seen.has(e.unit) || !models.has(e.from)) continue
        const u = e.unit
        seen.add(u)
        const staged = events.some(v => v.type === 'DEPLOY' && v.unit === u)
        let actor: T.Object3D
        if (staged) {
          actor = assets.get(file(u))!.clone(); actor.scale.setScalar(UNIT_SCALE)
          scene.add(actor); actor.position.copy(standing(e.from)); actor.rotation.y = homeYaw(u)
        } else {
          actor = rigged(g, e.from)!
          hidePlinth(e.from)
        }
        const crash = events.find(v => v.type === 'INTERCEPT' && v.unit === u)
        const moved = events.some(v => (v.type === 'MOVE' || v.type === 'BOARD') && v.unit === u)
        const victim = e.type === 'FIRE' ? rigged(g, e.at) : undefined
        const boardEvent = events.find(v => v.type === 'BOARD' && v.unit === u)
        const gate = boardEvent ? models.get(boardEvent.at) : undefined
        if (crash?.aa !== undefined) status.textContent = 'Phòng không đánh chặn'
        const aaModel = crash?.aa !== undefined ? rigged(g, crash.aa) : undefined
        const act: Act = {
          actor, from: actor.position.clone(), to: standing(e.at), homeYaw: homeYaw(u),
          fire: e.type === 'FIRE', stay: !moved, victim, waterTarget: water(e.at),
          crash: crash ? {at: standing(crash.at), aa: crash.aa === undefined ? undefined : standing(crash.aa), aaModel, water: water(crash.at)} : undefined,
          board: boardEvent ? {gate: gate?.userData.kind === 'base' ? rigged(g, boardEvent.at) : gate} : undefined,
          deploy: staged,
        }
        await choreo.perform(act)
        status.textContent = ''
        if (staged) scene.remove(actor)
      }
      for (const e of events) if (e.type === 'PROMOTE') { fx.begin(); fx.sparkle(standing(e.at)); sfx.promote(); await fx.wait(.9) }
    } finally {
      fx.clear()
      if (close) { camera.position.copy(position); controls.target.copy(oldTarget); camera.zoom = zoom; camera.updateProjectionMatrix() }
      marks.visible(true)
      container.classList.remove('busy'); busy = false; skip.hidden = true
    }
  }

  // ------------------------------------------------ gallery
  let current = 0
  function display() {
    clear()
    tools.querySelectorAll('button').forEach(v => { if (['Di chuyển', 'Khai hỏa'].includes(v.textContent ?? '')) v.hidden = current >= 20 })
    const f = files[current], o = place(f, 0, new T.Vector3(), -.58)
    const {tris, texture, forward, width} = o.userData
    status.textContent = rules[keys[Math.floor(current / 2)]][0] + ' · ' + (f.endsWith('0') ? 'Sơn Lôi' : 'Thanh Triều') + ' · ' + tris + ' tam giác · Rộng ' + width.toFixed(2) + ' · ' + (texture ? 'Đủ bản đồ PBR' : 'Thiếu bản đồ') + ' · ' + (forward ? 'Đúng hướng' : 'Kiểm tra hướng')
  }
  async function demo(n: number) {
    if (busy) return
    unlock(); display(); busy = true; skip.hidden = false
    const actor = models.get(0)!, jet = files[current].startsWith('jet')
    const start = new T.Vector3(-.3, 0, -.24), end = new T.Vector3(.3, 0, .24)
    camera.zoom = jet && n === 0 ? .42 : jet ? .5 : .66; camera.updateProjectionMatrix()
    actor.position.copy(start); actor.rotation.y = .9
    try {
      if (n === 2) {
        actor.position.set(0, 0, 0)
        await choreo.destroy(actor, false, start)
      } else {
        const target = n === 1 ? place(files[current >= 20 ? 1 : current ^ 1], 1, end, -2.2) : undefined
        await choreo.perform({actor, from: start.clone(), to: end.clone(), homeYaw: .9, fire: n === 1, stay: n === 1, victim: target, waterTarget: false, ground: 0})
      }
      await fx.wait(.4)
    } finally {
      fx.clear(); fx.clearScorch()
      busy = false; skip.hidden = true; camera.zoom = 1; camera.updateProjectionMatrix(); display()
    }
  }
  if (gallery) {
    document.body.classList.add('gallery')
    button('Đổi mẫu', () => { if (!busy) { current = (current + 1) % files.length; display() } })
    ;['Di chuyển', 'Khai hỏa', 'Bị hạ'].forEach((v, i) => button(v, () => void demo(i)))
    button('Về bàn cờ', () => location.assign('/')); display()
  }

  // ------------------------------------------------ frame loop
  let last = performance.now(), frames = 0, fps = 0, prev = performance.now()
  const coords = new T.Vector3(), edge = new T.Vector3()
  let cellPx = 0
  function insets() {
    if (gallery || !document.body.classList.contains('spatial')) { view.inset(0, 0); return }
    const rect = container.getBoundingClientRect(), asides = document.querySelectorAll('main > aside')
    const left = asides[0]?.getBoundingClientRect(), right = asides[1]?.getBoundingClientRect()
    view.inset(left ? Math.max(0, left.right - rect.left + 12) : 0, right ? Math.max(0, rect.right - right.left + 12) : 0)
  }
  new ResizeObserver(insets).observe(container)
  // Resolution follows the "Độ phân giải 3D" setting only. Automatic downscaling was
  // removed: resizing the canvas reallocates every render target and blinks, and load-time
  // shader compiles made it misread fast machines as slow.
  function loop(t: number) {
    if (!active) return
    const dt = Math.min(.05, (t - prev) / 1000); prev = t
    frames++
    if (t - last >= 1000) {
      fps = Math.round(frames * 1000 / (t - last)); frames = 0; last = t
      insets()
    }
    const desired = Math.min(devicePixelRatio, 1.5) * Number(localStorage.quality ?? 100) / 100
    if (Math.abs(renderer.getPixelRatio() - desired) > .01) view.setPixelRatio(desired)
    controls.update()
    tick(t / 1000)
    fx.update(dt * (speed || 1) * timeScale, t / 1000)
    marks.update(t / 1000)
    if (gallery && !busy) {
      const radar = models.get(0)?.getObjectByName('radar')
      if (radar) radar.rotation.y = t * .002
    }
    view.render(fx.shakeOffset)
    const w = canvas.clientWidth, h = canvas.clientHeight
    coords.set(0, STAND, 0).project(camera); edge.set(1, STAND, 0).project(camera)
    const px = Math.hypot((edge.x - coords.x) * w / 2, (edge.y - coords.y) * h / 2)
    if (Math.abs(px - cellPx) > .5) { cellPx = px; container.style.setProperty('--cell', Math.max(30, Math.min(96, px * .78)) + 'px') }
    const half = Math.max(30, Math.min(96, px * .78)) / 2
    for (const el of nodes) {
      coords.copy(standing(Number(el.dataset.p))).project(camera)
      el.style.transform = 'translate(' + ((coords.x + 1) * w / 2 - half) + 'px,' + ((1 - coords.y) * h / 2 - half * 1.25) + 'px)'
    }
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  const metrics = () => ({fps, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, scale: renderer.getPixelRatio(), particles: fx.particles, ...renderer.info.memory})
  if (import.meta.env.DEV) Object.assign(window, {__HT132__: {...Reflect.get(window, '__HT132__'), metrics, demo, scene: () => scene, bloom: (on: boolean) => { view.bloom.enabled = on }, cam: () => ({pos: camera.position.toArray(), target: controls.target.toArray(), zoom: camera.zoom, frustum: [camera.left, camera.right, camera.top, camera.bottom], near: camera.near, far: camera.far}), slow: (k: number) => { timeScale = k }, screen: (p: number) => { const v = standing(p).project(camera), r = canvas.getBoundingClientRect(); return [r.left + (v.x + 1) * r.width / 2, r.top + (1 - v.y) * r.height / 2] }, zoomTo: (z: number, a?: number, b?: number) => { if (a !== undefined) { const spot = standing(a).lerp(standing(b ?? a), .5).setY(0); camera.position.add(spot).sub(controls.target); controls.target.copy(spot) } camera.zoom = z; camera.updateProjectionMatrix() }, stress: async (n: number) => { if (!gallery) return; speed = 25; for (let i = 0; i < n; i++) await demo(1); speed = 1 }}})
  return {sync, show, unlock, container, toggle(on: boolean) { active = on; container.hidden = !on; if (on) { prev = performance.now(); insets(); requestAnimationFrame(loop) } }}
}
