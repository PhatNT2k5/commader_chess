import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import {spriteTexture} from './textures.ts'

import {sfx} from './audio.ts'
export {unlock} from './audio.ts'

// ---------------------------------------------------------------- particles
type Particle = {
  p: T.Vector3, v: T.Vector3, age: number, life: number,
  size: [number, number], color: [T.Color, T.Color], alpha: [number, number],
  drag: number, gravity: number, rot: number, spin: number, lift: number,
}
export type Emit = {
  at: T.Vector3, vel?: T.Vector3, life: number, size: [number, number],
  color: number | T.Color | [number | T.Color, number | T.Color], alpha?: [number, number],
  drag?: number, gravity?: number, delay?: number, spin?: number, lift?: number,
}
const toColor = (c: number | T.Color) => c instanceof T.Color ? c.clone() : new T.Color(c)
/** Hot colours above 1.0 so the bloom pass picks them up. */
export const hot = (hex: number, k: number) => new T.Color(hex).multiplyScalar(k)

function particleSystem(max: number, map: T.Texture, additive: boolean) {
  const geo = new T.BufferGeometry()
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), misc = new Float32Array(max * 2)
  geo.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('tint', new T.BufferAttribute(col, 4).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('misc', new T.BufferAttribute(misc, 2).setUsage(T.DynamicDrawUsage))
  const uniforms = {map: {value: map}, scale: {value: 100}}
  const mat = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
    vertexShader: /* glsl */`
      attribute vec4 tint; attribute vec2 misc;
      uniform float scale;
      varying vec4 vTint; varying float vRot;
      void main(){
        vTint = tint; vRot = misc.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_PointSize = misc.x * scale;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map;
      varying vec4 vTint; varying float vRot;
      void main(){
        vec2 uv = gl_PointCoord - .5;
        float c = cos(vRot), s = sin(vRot);
        uv = mat2(c,-s,s,c) * uv + .5;
        vec4 t = texture2D(map, uv);
        float a = t.a * vTint.a;
        if (a < .004) discard;
        gl_FragColor = vec4(vTint.rgb * t.rgb, a);
      }`,
  })
  const points = new T.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = additive ? 4 : 3
  const list: Particle[] = []
  return {
    points, uniforms,
    emit(e: Emit) {
      if (list.length >= max) list.shift()
      const [c0, c1] = Array.isArray(e.color) ? e.color : [e.color, e.color]
      list.push({
        p: e.at.clone(), v: e.vel?.clone() ?? new T.Vector3(), age: -(e.delay ?? 0), life: e.life,
        size: e.size, color: [toColor(c0), toColor(c1)], alpha: e.alpha ?? [1, 0],
        drag: e.drag ?? 0, gravity: e.gravity ?? 0, rot: Math.random() * 6.28, spin: e.spin ?? (Math.random() - .5) * 2,
        lift: e.lift ?? 0,
      })
    },
    update(dt: number) {
      let n = 0
      const c = new T.Color()
      for (let i = list.length - 1; i >= 0; i--) {
        const q = list[i]
        q.age += dt
        if (q.age >= q.life) { list.splice(i, 1); continue }
        if (q.age < 0) continue
        q.v.y += (q.gravity + q.lift) * dt
        q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt))
        q.p.addScaledVector(q.v, dt)
        q.rot += q.spin * dt
      }
      for (const q of list) {
        if (q.age < 0) continue
        const k = q.age / q.life
        pos[n * 3] = q.p.x; pos[n * 3 + 1] = q.p.y; pos[n * 3 + 2] = q.p.z
        c.copy(q.color[0]).lerp(q.color[1], k)
        col[n * 4] = c.r; col[n * 4 + 1] = c.g; col[n * 4 + 2] = c.b
        col[n * 4 + 3] = q.alpha[0] + (q.alpha[1] - q.alpha[0]) * k
        misc[n * 2] = q.size[0] + (q.size[1] - q.size[0]) * Math.sqrt(k)
        misc[n * 2 + 1] = q.rot
        n++
      }
      geo.setDrawRange(0, n)
      for (const name of ['position', 'tint', 'misc']) geo.attributes[name].needsUpdate = true
    },
    clear() { list.length = 0; geo.setDrawRange(0, 0) },
    get count() { return list.length },
  }
}

// ---------------------------------------------------------------- timeline
type Task = {elapsed: number, duration: number, step: (t: number, dt: number) => void, done: () => void}
const rand = (a: number, b: number) => a + Math.random() * (b - a)
const randDir = () => new T.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize()

export async function effects(scene: T.Scene, camera: T.OrthographicCamera, renderer: T.WebGLRenderer) {
  await R.init()
  const world = new R.World({x: 0, y: -9.81, z: 0})
  world.createCollider(R.ColliderDesc.cuboid(12, .05, 12).setTranslation(0, .01, 0))
  const glow = spriteTexture('glow'), smokeTex = spriteTexture('smoke'), scorchTex = spriteTexture('scorch')
  const fire = particleSystem(700, smokeTex, true)
  const sparks = particleSystem(700, glow, true)
  sparks.points.renderOrder = 5
  const smoke = particleSystem(1100, smokeTex, false)
  scene.add(fire.points, sparks.points, smoke.points)

  // Tracers: stretched glowing boxes.
  const tracerMat = new T.MeshBasicMaterial({color: hot(0xffc46b, 6), transparent: true, blending: T.AdditiveBlending, depthWrite: false})
  const tracerMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, 0, -.5), tracerMat, 64)
  tracerMesh.frustumCulled = false; tracerMesh.count = 0; scene.add(tracerMesh)
  type Tracer = {from: T.Vector3, to: T.Vector3, age: number, life: number, width: number, length: number}
  const tracers: Tracer[] = []

  // Projectiles built from primitives.
  const shellMat = new T.MeshStandardMaterial({color: 0x3a3a34, metalness: .7, roughness: .4})
  const missileBody = new T.MeshStandardMaterial({color: 0xe8e4da, metalness: .3, roughness: .45})
  const missileNose = new T.MeshStandardMaterial({color: 0xb83222, roughness: .5})
  const geoCache = {
    shell: new T.CapsuleGeometry(.014, .05, 3, 8).rotateX(Math.PI / 2),
    body: new T.CylinderGeometry(.016, .016, .13, 8).rotateX(Math.PI / 2),
    nose: new T.ConeGeometry(.016, .045, 8).rotateX(Math.PI / 2).translate(0, 0, .087),
    fin: new T.BoxGeometry(.06, .004, .03).translate(0, 0, -.05),
    bombBody: new T.CapsuleGeometry(.022, .06, 3, 8).rotateX(Math.PI / 2),
    bombFin: new T.BoxGeometry(.05, .004, .025).translate(0, 0, -.055),
  }
  function makeProjectile(kind: 'shell' | 'missile' | 'bomb' | 'grenade') {
    const g = new T.Group()
    if (kind === 'missile') {
      g.add(new T.Mesh(geoCache.body, missileBody), new T.Mesh(geoCache.nose, missileNose))
      const f1 = new T.Mesh(geoCache.fin, missileBody), f2 = f1.clone(); f2.rotation.z = Math.PI / 2; g.add(f1, f2)
    } else if (kind === 'bomb') {
      g.add(new T.Mesh(geoCache.bombBody, shellMat))
      const f1 = new T.Mesh(geoCache.bombFin, shellMat), f2 = f1.clone(); f2.rotation.z = Math.PI / 2; g.add(f1, f2)
    } else {
      const m = new T.Mesh(geoCache.shell, shellMat)
      if (kind === 'grenade') m.scale.set(1.4, 1.4, .7)
      g.add(m)
    }
    g.traverse(o => { o.castShadow = true })
    return g
  }

  // Debris with Rapier physics.
  const debrisGeo = new T.DodecahedronGeometry(.03, 0)
  const debrisMats = [0x2c2622, 0x4a4038, 0x6b5f52].map(c => new T.MeshStandardMaterial({color: c, roughness: .8, flatShading: true}))
  const debris = Array.from({length: 24}, (_, i) => {
    const mesh = new T.Mesh(debrisGeo, debrisMats[i % 3])
    mesh.castShadow = true; mesh.visible = false; scene.add(mesh)
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setEnabled(false).setAngularDamping(.4))
    world.createCollider(R.ColliderDesc.ball(.028).setRestitution(.35).setFriction(.8), body)
    return {mesh, body, age: 0, life: 0, scale: 1}
  })
  let debrisIndex = 0

  // Light flashes and shock rings.
  const flashes = Array.from({length: 3}, () => {
    const l = new T.PointLight(0xffa64a, 0, 4, 1.6); scene.add(l); return {light: l, age: 1, life: 1, power: 0}
  })
  let flashIndex = 0
  const ringMat = new T.MeshBasicMaterial({color: hot(0xffd8a0, 2), transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide})
  const rings = Array.from({length: 4}, () => {
    const m = new T.Mesh(new T.RingGeometry(.9, 1, 48).rotateX(-Math.PI / 2), ringMat.clone()); m.visible = false; scene.add(m)
    return {mesh: m, age: 1, life: 1, size: 1}
  })
  let ringIndex = 0
  const scorches = Array.from({length: 8}, () => {
    const m = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({map: scorchTex, transparent: true, depthWrite: false, opacity: .8, color: 0x000000}))
    m.visible = false; m.renderOrder = 2; scene.add(m); return m
  })
  let scorchIndex = 0

  const tasks: Task[] = []
  const projectiles = new Set<T.Object3D>()
  let skipping = false, shakeEnergy = 0, scale = 1
  const shakeOffset = new T.Vector3()

  /** Run `step` for `duration` seconds of animation time. Resolves immediately while skipping. */
  function run(duration: number, step: (t: number, dt: number) => void = () => {}) {
    return new Promise<void>(done => {
      if (skipping || duration <= 0) { step(1, 0); done(); return }
      tasks.push({elapsed: 0, duration, step, done})
    })
  }
  const wait = (s: number) => run(s)

  function emitFire(e: Emit) { if (!skipping) fire.emit(e) }
  function emitSmoke(e: Emit) { if (!skipping) smoke.emit(e) }
  function emitSpark(e: Emit) { if (!skipping) sparks.emit(e) }

  function flash(at: T.Vector3, power: number, color = 0xffa64a) {
    if (skipping || localStorage.flash === '1') return
    const f = flashes[flashIndex++ % flashes.length]
    f.light.position.copy(at); f.light.color.set(color); f.age = 0; f.life = .18 + power * .05; f.power = power
  }
  function shake(amount: number) { if (localStorage.shake !== '1') shakeEnergy = Math.max(shakeEnergy, amount) }
  function ring(at: T.Vector3, size: number, life = .45) {
    if (skipping) return
    const r = rings[ringIndex++ % rings.length]
    r.mesh.position.copy(at); r.mesh.position.y += .02; r.age = 0; r.life = life; r.size = size; r.mesh.visible = true
  }
  function scorch(at: T.Vector3, size: number) {
    const s = scorches[scorchIndex++ % scorches.length]
    s.position.set(at.x, .07, at.z); s.scale.setScalar(size); s.rotation.y = Math.random() * 6; s.visible = true
  }
  function tracer(from: T.Vector3, to: T.Vector3, speed = 9, width = .012, length = .22) {
    if (skipping) return
    tracers.push({from: from.clone(), to: to.clone(), age: 0, life: Math.max(.04, from.distanceTo(to) / speed), width, length})
  }
  function spawnDebris(at: T.Vector3, count: number, power = 1) {
    if (skipping) return
    for (let i = 0; i < count; i++) {
      const d = debris[debrisIndex++ % debris.length]
      d.body.setEnabled(true)
      d.body.setTranslation({x: at.x + rand(-.05, .05), y: at.y + .12, z: at.z + rand(-.05, .05)}, true)
      d.body.setLinvel({x: rand(-1.4, 1.4) * power, y: rand(1.2, 2.8) * power, z: rand(-1.4, 1.4) * power}, true)
      d.body.setAngvel({x: rand(-12, 12), y: rand(-12, 12), z: rand(-12, 12)}, true)
      d.mesh.visible = true; d.age = 0; d.life = rand(1.2, 1.9); d.scale = rand(.6, 1.5)
    }
  }

  // ------------------------------------------------ composite effects
  function muzzle(at: T.Vector3, dir: T.Vector3, size = 1) {
    for (let i = 0; i < 5; i++) emitSpark({at: at.clone().addScaledVector(dir, i * .028 * size), vel: dir.clone().multiplyScalar(rand(.4, 1.2) * size), life: .07 + i * .012, size: [.2 * size * (1 - i * .13), .06 * size], color: [hot(0xffe2a0, 6), hot(0xff7a20, 2)], alpha: [1, 0]})
    emitFire({at: at.clone().addScaledVector(dir, .04 * size), vel: dir.clone().multiplyScalar(.6 * size), life: .12, size: [.16 * size, .3 * size], color: [hot(0xffb060, 3), hot(0xff5010, 1)], alpha: [1, 0]})
    for (let i = 0; i < 4 * size; i++) emitSmoke({at: at.clone().addScaledVector(dir, .05 * size), vel: dir.clone().multiplyScalar(rand(.2, .6)).add(randDir().multiplyScalar(.12)).setY(rand(.05, .2)), life: rand(.6, 1.1), size: [.1 * size, .38 * size], color: [0x9b958a, 0x6f6c66], alpha: [.55, 0], drag: 2.5, delay: .03})
    flash(at, 3 * size, 0xffc070)
  }
  function smallHit(at: T.Vector3, water: boolean) {
    if (water) {
      for (let i = 0; i < 5; i++) emitSmoke({at, vel: new T.Vector3(rand(-.2, .2), rand(.6, 1.2), rand(-.2, .2)), life: .55, size: [.05, .12], color: 0xe8f6f8, alpha: [.9, 0], gravity: -3})
      return
    }
    for (let i = 0; i < 6; i++) emitSpark({at, vel: randDir().multiplyScalar(rand(.8, 1.8)).setY(rand(.4, 1.4)), life: rand(.15, .3), size: [.04, .01], color: [hot(0xffe0a0, 7), hot(0xff6010, 3)], gravity: -5})
    emitSmoke({at, vel: new T.Vector3(0, .3, 0), life: .7, size: [.08, .25], color: 0xa89a80, alpha: [.6, 0], drag: 1})
  }
  function explosion(at: T.Vector3, size = 1, water = false) {
    size *= scale
    if (!skipping) sfx.explosion(at.x / 6, size, water)
    shake(.06 * size)
    flash(at.clone().setY(at.y + .3), 3.5 * size * scale)
    ring(at, .9 * size)
    if (water) {
      for (let i = 0; i < 26 * size; i++) emitSmoke({at: at.clone().add(new T.Vector3(rand(-.08, .08), 0, rand(-.08, .08))), vel: new T.Vector3(rand(-.35, .35), rand(1.6, 3.2) * size, rand(-.35, .35)), life: rand(.7, 1.1), size: [.08, .26], color: [0xf3fbfc, 0xb9dde2], alpha: [.95, 0], gravity: -6, drag: .4})
      for (let i = 0; i < 12; i++) emitSmoke({at: at.clone().setY(.02), vel: new T.Vector3(Math.cos(i / 12 * 6.28), 0, Math.sin(i / 12 * 6.28)).multiplyScalar(.9 * size), life: 1, size: [.1, .4], color: 0xe8f4f2, alpha: [.7, 0], drag: 2.5})
      emitSpark({at: at.clone().setY(at.y + .05), life: .14, size: [.6 * size, .3], color: hot(0xffd890, 3)})
      return
    }
    emitSpark({at: at.clone().setY(at.y + .12), life: .1, size: [.7 * size, .4 * size], color: hot(0xffd9a0, 2.2)})
    for (let i = 0; i < 12 * size; i++) emitFire({at: at.clone().add(randDir().multiplyScalar(.08 * size)).setY(at.y + .1), vel: randDir().multiplyScalar(rand(.4, 1.1) * size).setY(rand(.3, 1.2) * size), life: rand(.3, .55), size: [rand(.18, .3) * size, rand(.45, .7) * size], color: [hot(0xffcf7a, 3.2), hot(0xc8340a, .7)], alpha: [1, 0], drag: 3.2, spin: rand(-3, 3)})
    for (let i = 0; i < 24 * size; i++) emitSpark({at: at.clone().setY(at.y + .12), vel: randDir().multiplyScalar(rand(1.6, 3.6) * size).setY(rand(.8, 3) * size), life: rand(.4, .8), size: [.035, .01], color: [hot(0xffecb0, 8), hot(0xff7020, 3)], gravity: -6, drag: .8})
    for (let i = 0; i < 22 * size; i++) emitSmoke({at: at.clone().add(randDir().multiplyScalar(.1 * size)).setY(at.y + .1), vel: randDir().multiplyScalar(rand(.15, .45) * size).setY(rand(.25, .7) * size), life: rand(1.6, 2.6), size: [rand(.25, .4) * size, rand(.8, 1.3) * size], color: [0x2a2520, 0x5e5850], alpha: [.9, 0], drag: 1.6, lift: .12, delay: rand(.08, .25)})
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2
      emitSmoke({at: at.clone().setY(.1), vel: new T.Vector3(Math.cos(a), .05, Math.sin(a)).multiplyScalar(rand(1.2, 1.8) * size), life: rand(.7, 1.1), size: [.12, .45 * size], color: 0xb4a17c, alpha: [.6, 0], drag: 3.2})
    }
    spawnDebris(at, Math.round(8 * size), size)
    scorch(at, .75 * size)
  }
  /** Continuous emitters used during movement. */
  function dust(at: T.Vector3, dir: T.Vector3, amount = 1) {
    emitSmoke({at: at.clone().add(new T.Vector3(rand(-.04, .04), .02, rand(-.04, .04))), vel: dir.clone().multiplyScalar(-rand(.1, .3)).setY(rand(.08, .2)), life: rand(.7, 1.2), size: [.08 * amount, .3 * amount], color: 0xc2ab7f, alpha: [.42 * amount, 0], drag: 1.6})
  }
  function foam(at: T.Vector3, spread: T.Vector3, size = 1) {
    emitSmoke({at: at.clone().setY(.03), vel: spread, life: rand(.9, 1.4), size: [.06 * size, .2 * size], color: 0xf2fbfb, alpha: [.75, 0], drag: 1.4})
  }
  function exhaust(at: T.Vector3, dir: T.Vector3, power: number) {
    emitSpark({at, vel: dir.clone().multiplyScalar(-rand(.6, 1.1)), life: .1 + power * .06, size: [.09 * power, .02], color: [hot(0xfff0c0, 5), hot(0xff6a20, 2)], alpha: [.9, 0]})
    if (Math.random() < .5) emitSmoke({at, vel: dir.clone().multiplyScalar(-.2), life: .8, size: [.04, .16], color: 0xc9c9c4, alpha: [.25 * power, 0], drag: 1})
  }
  function trail(at: T.Vector3, dir: T.Vector3) {
    emitSpark({at, vel: dir.clone().multiplyScalar(-.4), life: .1, size: [.08, .02], color: [hot(0xffe9b0, 3), hot(0xff5a10, 1.2)]})
    emitSmoke({at, vel: randDir().multiplyScalar(.04), life: rand(.8, 1.2), size: [.05, .2], color: [0xd6d2ca, 0x8f8c86], alpha: [.45, 0], drag: 1})
  }
  function burn(at: T.Vector3, power = 1) {
    if (Math.random() < .7) emitFire({at: at.clone().add(new T.Vector3(rand(-.08, .08), rand(0, .05), rand(-.08, .08))), vel: new T.Vector3(0, rand(.3, .6), 0), life: rand(.25, .45), size: [.14 * power, .05], color: [hot(0xffb050, 2.6), hot(0xff3a00, .8)]})
    emitSmoke({at: at.clone().setY(at.y + .1), vel: new T.Vector3(rand(-.05, .05), rand(.35, .6), rand(-.05, .05)), life: rand(1.4, 2.2), size: [.12 * power, .55 * power], color: [0x241f1b, 0x4d4842], alpha: [.7, 0], drag: .6})
  }
  function sparkle(at: T.Vector3) {
    for (let i = 0; i < 36; i++) emitSpark({at: at.clone().add(new T.Vector3(rand(-.2, .2), rand(0, .4), rand(-.2, .2))), vel: new T.Vector3(0, rand(.3, .9), 0), life: rand(.6, 1.2), size: [.06, 0], color: [hot(0xffe9a0, 8), hot(0xffb040, 3)], delay: rand(0, .4)})
    ring(at, .6, .7)
  }

  /** Fly a projectile along `path(t)`; it is oriented along its velocity and can emit a trail. */
  function projectile(kind: 'shell' | 'missile' | 'bomb' | 'grenade', duration: number, path: (t: number) => T.Vector3, smokeTrail: boolean | 'faint' = false) {
    const o = makeProjectile(kind)
    if (!skipping) { scene.add(o); projectiles.add(o) }
    const prev = new T.Vector3(), dir = new T.Vector3()
    return run(duration, (t, dt) => {
      const p = path(t)
      dir.subVectors(p, prev)
      if (dir.lengthSq() > 1e-9) { o.lookAt(p.clone().add(dir)); dir.normalize() }
      o.position.copy(p); prev.copy(p)
      if (kind === 'bomb' || kind === 'grenade') o.rotateZ(dt * 8)
      if (smokeTrail === 'faint' && t > 0 && t < 1 && Math.random() < dt * 60) emitSmoke({at: p.clone(), life: .7, size: [.025, .09], color: 0xc9c4b8, alpha: [.28, 0], drag: 1})
      else if (smokeTrail && t > 0 && t < 1 && Math.random() < dt * 70) trail(p.clone().addScaledVector(dir, -.07), dir)
      if (t >= 1) { scene.remove(o); projectiles.delete(o) }
    })
  }

  // ------------------------------------------------ frame update
  const m = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3()
  let physicsTime = 0
  function update(dt: number, time: number) {
    for (const t of [...tasks]) {
      t.elapsed += dt
      const k = Math.min(1, t.elapsed / t.duration)
      t.step(k, dt)
      if (k >= 1) { tasks.splice(tasks.indexOf(t), 1); t.done() }
    }
    fire.update(dt); sparks.update(dt); smoke.update(dt)
    const h = renderer.domElement.height
    const px = h / (camera.top - camera.bottom) * camera.zoom
    fire.uniforms.scale.value = sparks.uniforms.scale.value = smoke.uniforms.scale.value = px
    // Tracers
    let n = 0
    for (let i = tracers.length - 1; i >= 0; i--) {
      const tr = tracers[i]
      tr.age += dt
      if (tr.age >= tr.life) { tracers.splice(i, 1); continue }
      const k = tr.age / tr.life, len = tr.from.distanceTo(tr.to)
      const head = tr.from.clone().lerp(tr.to, k)
      const l = Math.min(tr.length, len * k)
      const d = tr.to.clone().sub(tr.from).normalize()
      q.setFromUnitVectors(new T.Vector3(0, 0, 1), d)
      m.compose(head, q, sc.set(tr.width, tr.width, l))
      tracerMesh.setMatrixAt(n++, m)
      if (n >= 64) break
    }
    tracerMesh.count = n; tracerMesh.instanceMatrix.needsUpdate = true
    // Physics debris
    physicsTime += dt
    let steps = 0
    while (physicsTime > 1 / 60 && steps < 4) { world.step(); physicsTime -= 1 / 60; steps++ }
    for (const d of debris) {
      if (!d.mesh.visible) continue
      d.age += dt
      const p = d.body.translation(), r = d.body.rotation()
      d.mesh.position.set(p.x, p.y, p.z); d.mesh.quaternion.set(r.x, r.y, r.z, r.w)
      d.mesh.scale.setScalar(d.scale * (1 - T.MathUtils.smoothstep(d.age, d.life * .7, d.life)))
      if (d.age >= d.life) { d.mesh.visible = false; d.body.setEnabled(false) }
    }
    for (const f of flashes) {
      f.age += dt
      f.light.intensity = f.age < f.life ? f.power * (1 - f.age / f.life) ** 2 : 0
    }
    for (const r of rings) {
      if (!r.mesh.visible) continue
      r.age += dt
      const k = r.age / r.life
      r.mesh.scale.setScalar(.05 + k * r.size)
      ;(r.mesh.material as T.MeshBasicMaterial).opacity = Math.max(0, 1 - k) * .8
      if (k >= 1) r.mesh.visible = false
    }
    shakeEnergy = Math.max(0, shakeEnergy - dt * .22)
    const s = shakeEnergy * shakeEnergy * 14
    shakeOffset.set(Math.sin(time * 71) * s, Math.sin(time * 53 + 1) * s * .6, Math.cos(time * 67) * s)
  }
  function clear() {
    for (const t of tasks.splice(0)) { t.step(1, 0); t.done() }
    fire.clear(); sparks.clear(); smoke.clear(); tracers.length = 0; tracerMesh.count = 0
    projectiles.forEach(o => scene.remove(o)); projectiles.clear()
    debris.forEach(d => { d.mesh.visible = false; d.body.setEnabled(false) })
    flashes.forEach(f => { f.light.intensity = 0; f.age = f.life })
    rings.forEach(r => { r.mesh.visible = false })
    shakeEnergy = 0; shakeOffset.set(0, 0, 0)
  }
  function clearScorch() { scorches.forEach(s => { s.visible = false }) }
  return {
    run, wait, update, clear, clearScorch, scorch, shakeOffset,
    muzzle, explosion, smallHit, dust, foam, exhaust, trail, burn, sparkle, tracer, projectile, ring, flash, shake, spawnDebris,
    emitFire, emitSmoke, emitSpark,
    get skipping() { return skipping },
    /** Scale explosions down for the close-up gallery. */
    setScale(k: number) { scale = k },
    skip() { skipping = true; for (const t of tasks.splice(0)) { t.step(1, 0); t.done() } },
    begin() { skipping = false },
    get busy() { return tasks.length > 0 },
    get particles() { return fire.count + sparks.count + smoke.count },
  }
}
export type FX = Awaited<ReturnType<typeof effects>>
