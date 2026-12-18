import * as T from 'three'
import type {FX} from './effects.ts'
import {sfx} from './audio.ts'

/** One unit's action on the board, already resolved into world positions. */
export type Act = {
  actor: T.Object3D
  from: T.Vector3
  to: T.Vector3
  homeYaw: number
  fire: boolean
  stay: boolean
  victim?: T.Object3D
  waterTarget: boolean
  crash?: {at: T.Vector3, aa?: T.Vector3, aaModel?: T.Object3D, water: boolean}
  board?: {carrier?: T.Object3D, gate?: T.Object3D}
  deploy?: boolean
  /** Board surface height (lower than `from.y`, which is the plinth top). */
  ground?: number
}

const GROUND = .066
const UP = new T.Vector3(0, 1, 0)
const clamp01 = (x: number) => T.MathUtils.clamp(x, 0, 1)
const smooth = (x: number) => { x = clamp01(x); return x * x * (3 - 2 * x) }
const smoother = (x: number) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10) }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const yawTo = (a: T.Vector3, b: T.Vector3) => Math.atan2(b.x - a.x, b.z - a.z)
const flat = (v: T.Vector3) => new T.Vector3(v.x, 0, v.z)
const rand = (a: number, b: number) => a + Math.random() * (b - a)
const world = (o: T.Object3D, local = new T.Vector3()) => o.localToWorld(local.clone())

type Rig = ReturnType<typeof rig>
function rig(o: T.Object3D) {
  o.rotation.order = 'YXZ'
  o.updateMatrixWorld(true)
  const kind: string = o.userData.kind
  const find = (n: string) => o.getObjectByName(n)
  const all = (re: RegExp) => { const out: T.Object3D[] = []; o.traverse(c => { if (re.test(c.name)) out.push(c) }); return out }
  const scale = o.scale.x || 1
  const wheels = all(/^wheel_[LR]\d+$/).map(w => {
    const size = new T.Box3().setFromObject(w).getSize(new T.Vector3())
    return {o: w, side: w.name[6] === 'L' ? -1 : 1, r: Math.max(.02, size.y / 2), x0: w.rotation.x}
  })
  const tracks = all(/^track_[LR]\d+$/).map(t => ({o: t, side: t.name[6] === 'L' ? -1 : 1, j: Number(t.name.slice(7))}))
  const soldiers = all(/^(rifleman|scout)/).filter(s => !/^(rifleman|scout).*_pivot/.test(s.name) && s.parent && !/^(rifleman|scout)/.test(s.parent.name))
  const turret = find('turret'), barrel = find('barrel'), launcher = find('launcher'), muzzle = find('muzzle')
  const mixer = o.animations.length ? new T.AnimationMixer(o) : undefined
  const actions: Record<string, T.AnimationAction> = {}
  if (mixer) for (const clip of o.animations) {
    const name = ['run', 'fire', 'idle'].find(n => clip.name.includes(n))
    if (name && !actions[name]) actions[name] = mixer.clipAction(clip)
  }
  let clip = ''
  const spinners = all(/^radar/), antennas = all(/^antenna/).map(a => ({o: a, x: a.rotation.x}))
  const rest = new Map<T.Object3D, {p: T.Vector3, r: T.Euler}>()
  for (const part of [turret, barrel, launcher, ...soldiers]) if (part) rest.set(part, {p: part.position.clone(), r: part.rotation.clone()})
  const r = {
    o, kind, scale, turret, barrel, launcher, muzzle, wheels, tracks, soldiers, rest,
    gear: all(/^gear_\d$/), flaps: all(/^flap_[LR]$/), exhausts: all(/^exhaust_[LR]$/),
    travel: [0, 0] as [number, number], sway: 0,
    play(name: string) {
      if (!mixer || clip === name) return
      clip = name
      for (const [n, a] of Object.entries(actions)) {
        if (n === name) { a.reset(); a.setEffectiveWeight(1); a.play() } else a.stop()
      }
    },
    frame(dt: number) {
      mixer?.update(dt * (clip === 'run' ? 1.5 : 1))
      for (const s of spinners) s.rotation.y += dt * 2.4
      r.sway *= Math.max(0, 1 - dt * 3)
      for (const a of antennas) a.o.rotation.x = a.x + r.sway * Math.sin(performance.now() / 40)
    },
    /** Advance wheels and track links by a world distance per side. */
    roll(left: number, right: number) {
      r.travel[0] += left / scale; r.travel[1] += right / scale
      for (const w of r.wheels) w.o.rotation.x += (w.side < 0 ? left : right) / w.r
      const len = .84 + .108 * Math.PI
      for (const t of r.tracks) {
        const travel = r.travel[t.side < 0 ? 0 : 1]
        const d = (((t.j / 38) * len + travel) % len + len) % len
        let z: number, rot: number, h: number
        if (d < .42) { z = -.19 + d; rot = 0; h = .01 }
        else if (d < .42 + .054 * Math.PI) { rot = (d - .42) / .054; z = .23 + .054 * Math.sin(rot); h = .064 - .054 * Math.cos(rot) }
        else if (d < .84 + .054 * Math.PI) { rot = Math.PI; z = .23 - (d - .42 - .054 * Math.PI); h = .118 }
        else { rot = Math.PI + (d - .84 - .054 * Math.PI) / .054; z = -.19 + .054 * Math.sin(rot); h = .064 - .054 * Math.cos(rot) }
        t.o.position.z = -z; t.o.position.y = h; t.o.rotation.x = rot
      }
    },
  }
  r.play('idle')
  return r
}

const VEHICLES = ['tank', 'command', 'engineer', 'rocket', 'artillery', 'flak']
const INFANTRY = ['infantry', 'militia']

export function choreographer(fx: FX) {
  let ground = GROUND
  // ------------------------------------------------ ground movement
  async function turn(r: Rig, yaw: number) {
    const start = r.o.rotation.y, diff = wrap(yaw - start)
    if (Math.abs(diff) < .03) return
    const foot = INFANTRY.includes(r.kind)
    const rate = foot ? 7 : r.kind === 'ship' ? 2.2 : r.kind === 'artillery' ? 2.4 : 3.4
    const dur = .1 + Math.abs(diff) / rate
    if (foot) r.play('run')
    else if (!fx.skipping && r.kind !== 'jet' && dur > .25) sfx.engine(r.kind, r.o.position.x / 6, dur + .1)
    let last = 0
    await fx.run(dur, (t, dt) => {
      const k = smoother(t), d = (k - last) * diff
      last = k
      r.o.rotation.y = start + diff * k
      if (r.kind === 'ship') r.o.rotation.z = -.08 * Math.sin(Math.PI * t) * Math.sign(diff)
      // Pivot turn: tracks/wheels on each side run in opposite directions.
      r.roll(d * .17, -d * .17)
      if (r.tracks.length && Math.random() < dt * 30) fx.dust(r.o.position, flat(new T.Vector3(Math.sin(r.o.rotation.y), 0, Math.cos(r.o.rotation.y))), .6)
      r.frame(dt)
    })
    if (foot) r.play('idle')
  }
  async function drive(r: Rig, from: T.Vector3, to: T.Vector3) {
    const dist = flat(to).distanceTo(flat(from))
    if (dist < .01) return
    const foot = INFANTRY.includes(r.kind), ship = r.kind === 'ship'
    const speed = foot ? .85 : ship ? 1.5 : r.kind === 'artillery' ? 1.25 : r.kind === 'tank' ? 1.7 : 2
    const dur = (foot ? .3 : .45) + dist / speed
    const dir = flat(to.clone().sub(from)).normalize()
    if (foot) r.play('run')
    if (!fx.skipping) { if (foot) sfx.steps(from.x / 6, dur); else sfx.engine(r.kind, from.x / 6, dur) }
    let last = 0, lastV = 0, dustAt = 0, pitch = 0
    await fx.run(dur, (t, dt) => {
      const s = smoother(t), travel = s * dist, step = travel - last
      last = travel
      const v = dt > 0 ? step / dt : 0, a = dt > 0 ? (v - lastV) / dt : 0
      lastV = v
      const p = from.clone().lerp(to, s)
      // Step down from the plinth onto the board, and back up at the end.
      const off = smooth(t / .18) * (1 - smooth((t - .82) / .18))
      p.y -= Math.max(0, from.y - (ship ? ground - .046 : ground)) * off
      r.o.position.copy(p)
      r.roll(step, step)
      r.frame(dt)
      if (foot) {
        r.o.position.y += .012 * Math.abs(Math.sin(travel / .09 * Math.PI)) * off
      } else if (ship) {
        r.o.rotation.z = .05 * Math.sin(t * 9)
        r.o.rotation.x = -.04 * off + .02 * Math.sin(t * 13)
        if (Math.random() < dt * 40) {
          const back = r.o.position.clone().addScaledVector(dir, -.32 * r.scale)
          const side = new T.Vector3(dir.z, 0, -dir.x)
          fx.foam(back, side.clone().multiplyScalar(.25).addScaledVector(dir, -.1), 1.2)
          fx.foam(back, side.clone().multiplyScalar(-.25).addScaledVector(dir, -.1), 1.2)
          fx.foam(r.o.position.clone().addScaledVector(dir, .35 * r.scale), side.clone().multiplyScalar(rand(-.3, .3)), .8)
        }
      } else {
        // Weight transfer: squat on acceleration, nose dives when braking.
        pitch += (T.MathUtils.clamp(-a * .012, -.07, .07) - pitch) * Math.min(1, dt * 12)
        r.o.rotation.x = pitch + .006 * Math.sin(travel * 60) * off
        if (travel - dustAt > .05) {
          dustAt = travel
          const back = r.o.position.clone().addScaledVector(dir, -.2 * r.scale)
          fx.dust(back, dir, r.tracks.length ? 1.2 : .8)
        }
      }
    })
    r.o.rotation.x = 0; r.o.rotation.z = 0
    if (foot) r.play('idle')
  }

  // ------------------------------------------------ weapons
  /** Turn the turret (or the whole unit) to face a point, and set gun elevation. */
  async function aim(r: Rig, target: T.Vector3, elevation?: number) {
    const useTurret = r.turret && !['artillery'].includes(r.kind)
    const barrelStart = r.barrel?.rotation.x ?? 0, launchStart = r.launcher?.rotation.x ?? 0
    if (!useTurret) await turn(r, yawTo(r.o.position, target))
    const tStart = r.turret?.rotation.y ?? 0
    const pivot = r.turret ? world(r.turret) : r.o.position
    const want = useTurret ? wrap(yawTo(pivot, target) - r.o.rotation.y) : tStart
    const diff = wrap(want - tStart)
    const dur = .18 + Math.abs(diff) / 4 + (elevation !== undefined ? .2 : 0)
    if (!fx.skipping && (useTurret || elevation !== undefined)) sfx.servo(pivot.x / 6, dur)
    await fx.run(dur, (t, dt) => {
      const k = smoother(t)
      if (useTurret && r.turret) r.turret.rotation.y = tStart + diff * k
      if (elevation !== undefined) {
        if (r.kind === 'rocket' && r.launcher) r.launcher.rotation.x = launchStart + (elevation - launchStart) * k
        else if (r.barrel) r.barrel.rotation.x = barrelStart + (elevation - barrelStart) * k
      }
      r.frame(dt)
    })
  }
  /** Return turret and gun to rest. */
  async function stow(r: Rig) {
    const parts = [r.turret, r.barrel, r.launcher].filter((p): p is T.Object3D => !!p)
    const from = parts.map(p => ({p, y: p.rotation.y, x: p.rotation.x, z: p.position.clone()}))
    if (!from.some(f => Math.abs(f.y - r.rest.get(f.p)!.r.y) > .02 || Math.abs(f.x - r.rest.get(f.p)!.r.x) > .02)) return
    await fx.run(.35, (t, dt) => {
      const k = smoother(t)
      for (const f of from) {
        const rest = r.rest.get(f.p)!
        f.p.rotation.y = f.y + (rest.r.y - f.y) * k
        f.p.rotation.x = f.x + (rest.r.x - f.x) * k
        f.p.position.lerpVectors(f.z, rest.p, k)
      }
      r.frame(dt)
    })
  }
  function muzzleOf(r: Rig) {
    const m = r.muzzle ?? r.o
    const p = world(m)
    const dir = r.barrel ? world(r.barrel, new T.Vector3(0, 0, 1)).sub(world(r.barrel)).normalize() : new T.Vector3(Math.sin(r.o.rotation.y), 0, Math.cos(r.o.rotation.y))
    return {p, dir}
  }
  /** Barrel kicks back along its own axis and springs home. */
  function recoil(r: Rig, amount: number, hull = 0) {
    const b = r.barrel, home = b ? r.rest.get(b)!.p.clone() : undefined
    const axis = b ? new T.Vector3(0, 0, 1).applyEuler(b.rotation) : undefined
    const pitch0 = r.o.rotation.x
    void fx.run(.45, t => {
      const kick = t < .12 ? smooth(t / .12) : 1 - smooth((t - .12) / .88)
      if (b && home && axis) b.position.copy(home).addScaledVector(axis, -amount * kick)
      if (hull) r.o.rotation.x = pitch0 - hull * kick * (1 - t)
    })
  }
  function soldierTips(r: Rig) {
    if (!r.soldiers.length) return [muzzleOf(r).p]
    return r.soldiers.map(s => world(s, new T.Vector3(.027, .224, .241)))
  }
  /** A gun shot with a visible round. Resolves at impact. */
  async function shell(from: T.Vector3, to: T.Vector3, apex: number, duration: number, kind: 'shell' | 'grenade' = 'shell', whistle = false) {
    if (whistle && !fx.skipping) void fx.wait(duration * .25).then(() => { if (!fx.skipping) sfx.whistle(to.x / 6, duration * .75) })
    await fx.projectile(kind, duration, t => from.clone().lerp(to, t).setY(from.y + (to.y - from.y) * t + apex * 4 * t * (1 - t)), apex > .3 ? 'faint' : false)
  }
  async function missile(from: T.Vector3, launchDir: T.Vector3, to: T.Vector3, duration: number, loft = .7) {
    const p1 = from.clone().addScaledVector(launchDir, .45)
    const p2 = to.clone().lerp(from, .35).setY(Math.max(from.y, to.y) + loft)
    const curve = new T.CubicBezierCurve3(from, p1, p2, to)
    if (!fx.skipping) sfx.missile(from.x / 6, duration)
    await fx.projectile('missile', duration, t => curve.getPoint(t * t * (.6 + .4 * t)), true)
  }
  function burst(from: () => T.Vector3, to: T.Vector3, shots: number, interval: number, opts: {flash?: number, spread?: number, speed?: number, water?: boolean, width?: number, sound?: 'mg' | 'rifle' | 'flak'} = {}) {
    const promises: Promise<void>[] = []
    for (let i = 0; i < shots; i++) {
      promises.push(fx.wait(i * interval).then(async () => {
        const a = from(), b = to.clone().add(new T.Vector3(rand(-1, 1), rand(0, .6), rand(-1, 1)).multiplyScalar(opts.spread ?? .08))
        const d = b.clone().sub(a).normalize()
        fx.muzzle(a, d, opts.flash ?? .35)
        if (!fx.skipping) (opts.sound === 'mg' ? sfx.machineGun : opts.sound === 'flak' ? sfx.flak : sfx.rifle)(a.x / 6)
        const speed = opts.speed ?? 9
        fx.tracer(a, b, speed, opts.width ?? .01, .18)
        await fx.wait(a.distanceTo(b) / speed)
        fx.smallHit(b, opts.water ?? false)
        if (!fx.skipping && Math.random() < .5) sfx.ricochet(b.x / 6, opts.water ?? false)
      }))
    }
    return Promise.all(promises)
  }

  /** The unit-specific attack. `impact` fires once, when the decisive round lands. */
  async function attack(r: Rig, target: T.Vector3, water: boolean, impact: () => void, victim?: T.Object3D) {
    const aimPoint = target.clone().setY(target.y + .1)
    const dist = flat(target).distanceTo(flat(r.o.position))
    switch (r.kind) {
      case 'tank': {
        await aim(r, target, -.03)
        await fx.wait(.08)
        const m = muzzleOf(r)
        fx.muzzle(m.p, m.dir, 1.2); recoil(r, .07, .07); fx.shake(.025)
        fx.ring(r.o.position, .7, .35)
        sfx.cannon(m.p.x / 6)
        const dur = .1 + dist * .055
        fx.tracer(m.p, aimPoint, dist / dur, .025, .3)
        await shell(m.p, aimPoint, .03, dur)
        impact()
        break
      }
      case 'artillery': {
        await aim(r, target, -.95)
        await fx.wait(.1)
        const m = muzzleOf(r)
        fx.muzzle(m.p, m.dir, 1.7); recoil(r, .1, .05); fx.shake(.045)
        fx.ring(r.o.position, 1.1, .5)
        for (let i = 0; i < 10; i++) fx.dust(r.o.position, new T.Vector3(Math.cos(i), 0, Math.sin(i)), 1.4)
        sfx.bigGun(m.p.x / 6)
        await shell(m.p, target.clone().setY(target.y + .05), .85 + dist * .12, .75 + dist * .07, 'shell', true)
        impact()
        break
      }
      case 'rocket': {
        await aim(r, target, -.78)
        await fx.wait(.08)
        const launcher = r.launcher ?? r.o
        const tubes = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([s, h]) => new T.Vector3(s * .063, h * .055, .3))
        const salvo = tubes.map((local, i) => fx.wait(i * .16).then(async () => {
          const from = world(launcher, local)
          const dir = world(launcher, local.clone().setZ(1)).sub(from).normalize()
          fx.muzzle(from, dir.clone().negate(), .6)
          if (!fx.skipping) sfx.launchThump(from.x / 6)
          fx.emitSmoke({at: from.clone().addScaledVector(dir, -.15), vel: dir.clone().multiplyScalar(-.6), life: 1.2, size: [.15, .5], color: 0xd8d4ca, alpha: [.7, 0], drag: 2})
          const hit = i === 0 ? target.clone() : target.clone().add(new T.Vector3(rand(-.28, .28), 0, rand(-.28, .28)))
          await missile(from, dir, hit.setY(target.y + .04), .62 + dist * .06, .55 + dist * .08)
          if (i === 0) impact()
          else fx.explosion(hit, .55, water)
        }))
        await Promise.all(salvo)
        break
      }
      case 'flak': {
        await aim(r, target, -.22)
        const b = r.barrel ?? r.o, local = r.muzzle?.position.clone() ?? new T.Vector3()
        let flip = 1
        await burst(() => { flip = -flip; return world(b, local.clone().setX(local.x * flip)) }, aimPoint, 14, .055, {flash: .45, spread: .1, speed: 11, water, width: .014, sound: 'flak'})
        impact()
        break
      }
      case 'ship': {
        const naval = victim?.userData.kind === 'ship'
        if (naval) {
          await aim(r, target)
          const from = r.o.position.clone().setY(r.o.position.y + .22 * r.scale)
          fx.muzzle(from, UP, .7)
          await missile(from, UP.clone().add(flat(target.clone().sub(from)).normalize().multiplyScalar(.4)).normalize(), target.clone().setY(target.y + .05), .8 + dist * .05, .9)
          impact()
        } else {
          await aim(r, target, -.12)
          for (let i = 0; i < 2; i++) {
            const m = muzzleOf(r)
            fx.muzzle(m.p, m.dir, 1); recoil(r, .05)
            sfx.cannon(m.p.x / 6, 1.1)
            const done = shell(m.p, aimPoint, .35 + dist * .06, .45 + dist * .05)
            if (i === 1) { await done; impact() } else { void done.then(() => fx.explosion(target.clone().add(new T.Vector3(rand(-.2, .2), 0, rand(-.2, .2))), .5, water)); await fx.wait(.3) }
          }
        }
        break
      }
      case 'command': {
        await aim(r, target, .05)
        await burst(() => muzzleOf(r).p, aimPoint, 9, .07, {flash: .4, water, sound: 'mg'})
        impact()
        break
      }
      case 'engineer':
      case 'infantry':
      case 'militia': {
        await turn(r, yawTo(r.o.position, target))
        r.play('fire')
        const tips = soldierTips(r)
        const shots = burst(() => tips[Math.floor(Math.random() * tips.length)], aimPoint, 10, .085, {flash: .3, spread: .1, water})
        if (r.kind !== 'infantry') {
          await fx.wait(.35)
          const from = tips[0].clone()
          await shell(from, target.clone().setY(target.y + .04), .35 + dist * .05, .5 + dist * .05, 'grenade')
        } else await fx.wait(.45)
        await shots
        r.play('idle')
        impact()
        break
      }
      default: {
        await fx.wait(.2)
        impact()
      }
    }
  }

  // ------------------------------------------------ destruction
  function char(o: T.Object3D) {
    const mats: T.MeshStandardMaterial[] = []
    o.traverse(c => {
      if (c instanceof T.Mesh) {
        const m = (Array.isArray(c.material) ? c.material[0] : c.material) as T.MeshStandardMaterial
        const copy = m.clone(); c.material = copy
        if (copy.color) mats.push(copy)
      }
    })
    const base = mats.map(m => m.color.clone())
    return (k: number, ember: number) => mats.forEach((m, i) => {
      m.color.copy(base[i]).lerp(new T.Color(0x16130f), k)
      if (m.emissive) m.emissive.setRGB(ember * .22, ember * .05, 0)
    })
  }
  async function destroy(victim: T.Object3D, water: boolean, from?: T.Vector3) {
    const kind: string = victim.userData.kind
    victim.rotation.order = 'YXZ'
    const at = victim.position.clone()
    const size = kind === 'base' ? 1.5 : kind === 'ship' ? 1.35 : kind === 'tank' ? 1.25 : INFANTRY.includes(kind) ? .85 : 1
    fx.explosion(at, size, water && kind !== 'ship' ? false : water)
    const burnt = char(victim)
    const push = from ? flat(at.clone().sub(from)).normalize() : new T.Vector3()
    const turret = victim.getObjectByName('turret')
    const soldiers: T.Object3D[] = []
    victim.traverse(c => { if (/^(rifleman|scout)/.test(c.name) && c.parent && !/^(rifleman|scout)/.test(c.parent.name)) soldiers.push(c) })
    const fall = soldiers.map(() => ({dir: rand(-1, 1) > 0 ? 1 : -1, delay: rand(0, .15)}))
    const tilt = new T.Vector3(rand(-.25, .25), 0, rand(-.25, .25))
    const turretStart = turret?.position.clone()
    const sinkTo = kind === 'ship' ? -.35 : -.12
    await fx.run(kind === 'ship' ? 2.1 : 1.6, (t, dt) => {
      const k = smooth(t / .3)
      burnt(k, smooth(t / .12) * Math.max(0, 1 - t * 2) * (1 + .3 * Math.sin(t * 40)))
      if (t < .25) victim.position.copy(at).addScaledVector(push, .06 * smooth(t / .25)).setY(at.y + .05 * Math.sin(Math.PI * t / .25))
      if (kind === 'tank' && turret && turretStart) {
        const u = clamp01(t / .7)
        turret.position.copy(turretStart).setY(turretStart.y + Math.sin(Math.PI * u) * .55)
        turret.rotation.x = u * 5; turret.rotation.z = u * 2
      }
      if (kind === 'ship') { victim.rotation.z = smooth(t / .8) * .5; victim.rotation.x = smooth(t) * .25 }
      else if (kind === 'base') victim.scale.y = victim.scale.x * (1 - .55 * smooth(t / .35))
      else if (soldiers.length) soldiers.forEach((s, i) => { s.rotation.x = .16 + fall[i].dir * 1.45 * smooth((t - fall[i].delay) / .3) })
      else { victim.rotation.x = tilt.x * k; victim.rotation.z = tilt.z * k }
      if (kind === 'jet') victim.rotation.z = .5 * k
      const sink = smooth((t - .55) / .45)
      victim.position.y = (t < .25 ? victim.position.y : at.y) + (sinkTo - at.y) * sink
      if (Math.random() < dt * 22 && t < .9) fx.burn(at, kind === 'base' ? 1.3 : 1)
      if (kind === 'ship' && Math.random() < dt * 20) fx.foam(at, new T.Vector3(rand(-.3, .3), 0, rand(-.3, .3)), 1.3)
    })
    victim.visible = false
  }

  // ------------------------------------------------ aircraft
  function flightCurve(a: T.Vector3, b: T.Vector3, loop: boolean) {
    const d = flat(b.clone().sub(a)), L = d.length()
    d.normalize()
    const h = Math.min(1.05, .45 + L * .16)
    const at = (base: T.Vector3, ...terms: [T.Vector3, number][]) => terms.reduce((p, [v, k]) => p.addScaledVector(v, k), base.clone())
    if (!loop) {
      const mid = a.clone().lerp(b, .5)
      return new T.CatmullRomCurve3([
        a, at(a, [d, .16]).setY(a.y + .02), at(a, [d, .26 + L * .14]).setY(a.y + h * .55),
        mid.clone().setY(a.y + h), at(b, [d, -(.26 + L * .14)]).setY(b.y + h * .55), at(b, [d, -.16]).setY(b.y + .02), b,
      ], false, 'centripetal')
    }
    // Bombing run: pass over the target, turn back towards the side of the board, land home.
    let side = new T.Vector3(d.z, 0, -d.x)
    if (Math.abs(b.x + side.x * .9) > Math.abs(b.x - side.x * .9)) side.negate()
    if (Math.abs(b.z + side.z * .9) > 5.2) side = side.negate()
    const H = (k: number) => a.y + h * k
    return new T.CatmullRomCurve3([
      a, at(a, [d, .16]).setY(a.y + .02), at(a, [d, .32 + L * .1]).setY(H(.6)),
      at(b, [d, -.45]).setY(H(1)), at(b, [d, .25]).setY(H(1)),
      at(b, [d, .6], [side, .35]).setY(H(1)), at(b, [d, .4], [side, .9]).setY(H(.95)),
      at(b, [d, -.15], [side, 1.05]).setY(H(.9)), a.clone().lerp(b, .5).addScaledVector(side, .8).setY(H(.75)),
      at(a, [d, .75], [side, .3]).setY(H(.45)), at(a, [d, .3], [side, .05]).setY(a.y + .08), at(a, [d, .1]).setY(a.y + .01), a,
    ], false, 'centripetal')
  }
  /** Orient along a curve with coordinated banking. */
  function pose(o: T.Object3D, curve: T.Curve<T.Vector3>, u: number, ground: number) {
    const e = .012
    const p = curve.getPointAt(u), tan = curve.getTangentAt(u)
    const t0 = curve.getTangentAt(Math.max(0, u - e)), t1 = curve.getTangentAt(Math.min(1, u + e))
    const lateral = flat(t1.clone().sub(t0)).multiplyScalar(curve.getLength() * 1.4)
    if (lateral.length() > 1.1) lateral.setLength(1.1)
    const air = clamp01((p.y - ground) / .15)
    const up = UP.clone().addScaledVector(lateral, air).normalize()
    // Hold the nose level while rolling on the ground.
    const look = tan.clone()
    if (air < .2) look.y *= air * 5
    o.position.copy(p)
    o.up.copy(up)
    o.lookAt(p.clone().add(look))
    return {p, tan, air}
  }
  function jetFrame(r: Rig, air: number, dt: number, power: number) {
    for (const g of r.gear) g.rotation.x = 1.5 * smooth((air - .25) / .4)
    for (const f of r.flaps) f.rotation.x = (f.name.endsWith('L') ? 1 : -1) * .3 * (1 - air)
    if (Math.random() < dt * 50) for (const ex of r.exhausts) {
      const back = world(ex, new T.Vector3(0, 0, -.04))
      const dir = world(ex, new T.Vector3(0, 0, 1)).sub(world(ex)).normalize()
      fx.exhaust(back, dir, power)
    }
  }
  async function fly(r: Rig, act: Act) {
    const {from, to} = act
    const loop = act.fire && act.stay
    const L = flat(to).distanceTo(flat(from))
    if (L < .01) return
    await turn(r, yawTo(from, to))
    const curve = flightCurve(from, to, loop)
    const dur = .55 + curve.getLength() / 1.75
    if (!fx.skipping) sfx.jet(from.x / 6, dur)
    /** Curve parameter where the jet is closest to a ground point while airborne. */
    const over = (spot: T.Vector3, limit = 1) => {
      let best = Infinity, at = .5
      for (let i = 0; i <= 200; i++) {
        const u = i / 200 * limit, p = curve.getPointAt(u)
        const dd = flat(p).distanceTo(flat(spot))
        if (p.y > from.y + .2 && dd < best) { best = dd; at = u }
      }
      return at
    }
    const release = over(to, loop ? .6 : 1)
    const fireAt = loop ? release - .07 : Math.max(.2, release - .22)
    const crashU = act.crash ? T.MathUtils.clamp(Math.max(over(act.crash.at, loop ? .6 : 1), act.fire ? release + .06 : 0), .25, .85) : 2
    const total = act.crash ? dur * crashU + 1.6 : dur
    let fired = false, shot = false, down = false
    let fall: {p: T.Vector3, v: T.Vector3, spin: number} | undefined
    const pending: Promise<void>[] = []
    await fx.run(total, (t, dt) => {
      if (!fall) {
        const u = act.crash ? Math.min(crashU, t * total / dur) : smooth(t) * .15 + t * .85
        const {p, tan, air} = pose(r.o, curve, Math.min(1, u), from.y)
        jetFrame(r, air, dt, air > .1 ? 1 : .6)
        r.frame(dt)
        if (act.fire && !fired && u >= fireAt) {
          fired = true
          pending.push(loop ? bombs(p.clone(), tan.clone(), to, act) : jetMissiles(r, to, act))
        }
        if (act.crash && !shot && u >= crashU - .16) {
          shot = true
          pending.push(antiAir(act.crash.aa, act.crash.aaModel, () => r.o.position.clone()).then(() => {
            if (fall || fx.skipping) return
            fx.explosion(r.o.position.clone(), .7, false)
            fall = {p: r.o.position.clone(), v: tan.clone().multiplyScalar(1.1).setY(.25), spin: 0}
          }))
        }
        if (act.crash && u >= crashU && !shot) fall = {p: r.o.position.clone(), v: tan.clone(), spin: 0}
      } else if (!down && dt > 0) {
        fall.v.y -= 2.8 * dt
        fall.p.addScaledVector(fall.v, dt)
        fall.spin += dt * 9
        r.o.position.copy(fall.p)
        r.o.up.set(Math.sin(fall.spin), Math.cos(fall.spin), 0)
        r.o.lookAt(fall.p.clone().add(fall.v))
        if (Math.random() < dt * 40) fx.burn(r.o.position, .7)
        if (!fall.spin || fall.spin < dt * 9.5) { if (!fx.skipping) sfx.crash(fall.p.x / 6) }
        if (fall.p.y <= ground) {
          down = true
          r.o.visible = false
          fx.explosion(fall.p.setY(ground), 1.1, act.crash?.water ?? false)
        }
      }
    })
    if (act.crash && !down) {
      r.o.visible = false
      if (!fx.skipping) fx.explosion(r.o.position.clone().setY(ground), 1, act.crash.water)
    }
    await Promise.all(pending)
    if (!act.crash) {
      r.o.up.copy(UP)
      r.o.rotation.x = 0; r.o.rotation.z = 0
      await turn(r, act.homeYaw)
    }
  }
  let onVictim: () => void = () => {}
  async function bombs(release: T.Vector3, dir: T.Vector3, target: T.Vector3, act: Act) {
    if (!fx.skipping) sfx.bombDrop(target.x / 6)
    const drops = [0, .07].map((delay, i) => fx.wait(delay).then(() => {
      const start = release.clone().add(new T.Vector3(i ? .05 : -.05, -.05, 0))
      const land = i ? target.clone().add(flat(dir).normalize().multiplyScalar(.18)) : target.clone()
      return fx.projectile('bomb', .55, t => start.clone().lerp(land, t).setY(start.y + (land.y - start.y) * t * t))
    }))
    await drops[0]
    onVictim()
    await drops[1]
    fx.explosion(target.clone().add(flat(dir).normalize().multiplyScalar(.18)), .6, act.waterTarget)
  }
  async function jetMissiles(r: Rig, target: T.Vector3, act: Act) {
    const shots = [-1, 1].map((s, i) => fx.wait(i * .12).then(async () => {
      const from = world(r.o, new T.Vector3(s * .234, .087, .02))
      const dir = world(r.o, new T.Vector3(s * .234, .087, 1)).sub(from).normalize()
      fx.muzzle(from, dir.clone().negate(), .4)
      const hit = i ? target.clone().add(new T.Vector3(rand(-.15, .15), 0, rand(-.15, .15))) : target.clone()
      await missile(from, dir, hit.setY(target.y + .04), .5, .05)
      if (i === 0) onVictim()
      else fx.explosion(hit, .5, act.waterTarget)
    }))
    await Promise.all(shots)
  }
  /** The AA unit that downs an aircraft: turret tracks the jet and fires. */
  async function antiAir(origin: T.Vector3 | undefined, model: T.Object3D | undefined, aimAt: () => T.Vector3) {
    if (!origin) return
    const r = model ? rig(model) : undefined
    const kind = r?.kind ?? 'flak'
    const start = r ? muzzleOf(r).p : origin.clone().setY(origin.y + .25)
    if (r?.turret) {
      const turret = r.turret, t0 = turret.rotation.y
      const want = wrap(yawTo(world(turret), aimAt()) - r.o.rotation.y)
      void fx.run(.2, t => { turret.rotation.y = t0 + wrap(want - t0) * smooth(t) })
      if (r.barrel && kind === 'flak') { const b = r.barrel, x0 = b.rotation.x; void fx.run(.2, t => { b.rotation.x = x0 + (-1.1 - x0) * smooth(t) }) }
    }
    if (kind === 'flak') {
      const shots: Promise<void>[] = []
      for (let i = 0; i < 8; i++) shots.push(fx.wait(i * .045).then(async () => {
        const a = r ? muzzleOf(r).p : start, b = aimAt().add(new T.Vector3(rand(-.1, .1), rand(-.1, .1), rand(-.1, .1)))
        fx.muzzle(a, b.clone().sub(a).normalize(), .4)
        if (!fx.skipping) sfx.flak(a.x / 6)
        fx.tracer(a, b, 14, .014, .25)
        await fx.wait(a.distanceTo(b) / 14)
        fx.emitSpark({at: b, life: .2, size: [.18, .05], color: [new T.Color(5, 3.4, 1.6), new T.Color(2, .6, .1)]})
        fx.emitSmoke({at: b, life: 1, size: [.1, .3], color: 0x2e2a26, alpha: [.8, 0]})
      }))
      await Promise.all(shots)
    } else {
      const from = start.clone()
      fx.muzzle(from, UP, .6)
      if (!fx.skipping) sfx.missile(from.x / 6, .5)
      const o0 = from.clone()
      await fx.projectile('missile', .5, t => {
        const goal = aimAt()
        return o0.clone().lerp(goal, t * t).setY(o0.y + (goal.y - o0.y) * Math.sqrt(t) )
      }, true)
    }
  }

  // ------------------------------------------------ entry point
  async function perform(act: Act) {
    fx.begin()
    ground = act.ground ?? GROUND
    const r = rig(act.actor)
    const {from, to} = act
    const scale = r.o.scale.x
    if (act.deploy) {
      const s0 = scale * .35
      await fx.run(.3, t => { r.o.scale.setScalar(s0 + (scale - s0) * smooth(t)); r.o.position.y = from.y + .12 * (1 - smooth(t)) })
    }
    let victimPromise: Promise<void> = Promise.resolve()
    const killVictim = () => { if (act.victim) victimPromise = destroy(act.victim, act.waterTarget, from) }
    onVictim = killVictim
    const crashOnly = act.crash && flat(from).distanceTo(flat(to)) < .01 && !act.fire
    if (crashOnly && act.crash) {
      // Parked aircraft caught inside an AA umbrella at the end of the turn.
      await antiAir(act.crash.aa, act.crash.aaModel, () => r.o.position.clone().setY(r.o.position.y + .1))
      await destroy(r.o, act.crash.water)
    } else if (r.kind === 'jet') {
      await fly(r, act)
    } else {
      if (act.fire) {
        await attack(r, to, act.waterTarget, killVictim, act.victim)
        await fx.wait(act.stay ? .35 : .55)
        await stow(r)
      }
      if (!act.stay) {
        if (act.board?.gate) openGate(act.board.gate)
        await turn(r, yawTo(from, to))
        await drive(r, from, to)
        if (act.board) {
          const s0 = r.o.scale.x
          await fx.run(.3, t => { r.o.scale.setScalar(s0 * (1 - .62 * smooth(t))); r.o.position.y = to.y + .15 * smooth(t) })
        } else await turn(r, act.homeYaw)
      } else if (act.fire) await turn(r, act.homeYaw)
    }
    await victimPromise
    fx.begin()
  }
  function openGate(gate: T.Object3D) {
    const doors: {o: T.Object3D, x: number}[] = []
    gate.traverse(o => { if (o.name.startsWith('door')) doors.push({o, x: o.position.x}) })
    void fx.run(1.4, t => { const k = Math.sin(Math.PI * Math.min(1, t * 1.2)); for (const d of doors) d.o.position.x = d.x * (1 + k) })
  }
  return {perform, destroy, rig, VEHICLES}
}
