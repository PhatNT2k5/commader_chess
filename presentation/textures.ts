import * as T from 'three'

// Deterministic value noise so the board looks the same on every load.
function hash(i: number, j: number): number {
  let h = (i * 374761393 + j * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
export function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
export function fbm(x: number, y: number, octaves = 4): number {
  let sum = 0, amp = .5, f = 1
  for (let o = 0; o < octaves; o++) { sum += amp * noise(x * f + o * 17.3, y * f - o * 9.1); f *= 2; amp *= .5 }
  return sum
}

/** Signed distance-like field: < 0 is water, > 0 is land (same shape the engine's water() uses). */
export const surf = (a: number, b: number) =>
  Math.min(a + 3.05 + .12 * Math.sin(b * 4) + .055 * Math.sin(b * 11) - 2.16 * Math.exp(-b * b * 2.7), Math.abs(b) - .205 - .046 * Math.sin(a * 5))
/** Distance to the dirt roads, in board units. */
export const road = (a: number, b: number) =>
  Math.min(Math.abs(Math.sin(.9 * b) * .48 + 2.05 - a), Math.abs(Math.sin(a * 1.25) * .35 + 2.2 - Math.abs(b)) * 1.2)
/** Terrain height in board units. */
export function height(a: number, b: number): number {
  const s = surf(a, b)
  if (s < 0) return Math.max(-.2, s * .7) - .012
  const ridge = T.MathUtils.smoothstep(s, 0, .14)
  const gx = a - Math.round(a), gz = b - Math.floor(b) - .5
  const flat = Math.min(1, Math.hypot(gx, gz) * 2.2)
  const hills = (fbm(a * .8, b * .8, 3) - .45) * .05 * flat * T.MathUtils.smoothstep(s, .2, .6)
  return -.004 + .05 * ridge + Math.max(0, hills) * (1 - T.MathUtils.smoothstep(road(a, b), .25, 0))
}

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)
const hex = (n: number) => [(n >> 16) & 255, (n >> 8) & 255, n & 255]

/** Painted terrain colour map covering x∈[-5.5,5.5], z∈[-6,6], with engraved grid. */
export function terrainTexture(renderer: T.WebGLRenderer): T.CanvasTexture {
  const W = 880, H = 960, scale = 2.5
  const small = document.createElement('canvas'); small.width = W; small.height = H
  const ctx = small.getContext('2d')!
  const img = ctx.createImageData(W, H)
  const grassA = hex(0x6b7f3f), grassB = hex(0x8c9a50), grassDark = hex(0x55692f), field = hex(0xa9a25c)
  const sandDry = hex(0xdcc38b), sandWet = hex(0xa9925f), seabed = hex(0x5f7d6c), deep = hex(0x2f5356)
  const dirt = hex(0xb39566), rut = hex(0x8d7350)
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const a = (px + .5) / W * 11 - 5.5, b = (py + .5) / H * 12 - 6
      const s = surf(a, b), n = fbm(a * 1.4, b * 1.4), n2 = fbm(a * 5, b * 5, 3), grain = hash(px, py)
      let c: number[]
      if (s < 0) c = mix(mix(sandWet, seabed, T.MathUtils.smoothstep(-s, 0, .08)), deep, T.MathUtils.smoothstep(-s, .06, .4))
      else {
        const sand = 1 - T.MathUtils.smoothstep(s, .1 + n * .08, .2 + n * .1)
        let g = mix(grassA, grassB, T.MathUtils.smoothstep(n, .3, .7))
        g = mix(g, grassDark, T.MathUtils.smoothstep(n2, .55, .75) * .7)
        g = mix(g, field, T.MathUtils.smoothstep(fbm(a * .45 + 40, b * .45), .58, .66) * .55)
        c = mix(g, mix(sandWet, sandDry, T.MathUtils.smoothstep(s, 0, .06)), sand)
        const r = road(a, b)
        const path = 1 - T.MathUtils.smoothstep(r, .075 + n2 * .03, .12 + n2 * .03)
        c = mix(c, dirt, path * (s > .12 ? 1 : 0))
        const ruts = Math.max(0, 1 - Math.abs(r - .035) / .012) * path
        c = mix(c, rut, ruts * .5)
      }
      const shade = .92 + grain * .12
      const o = (py * W + px) * 4
      img.data[o] = c[0] * shade; img.data[o + 1] = c[1] * shade; img.data[o + 2] = c[2] * shade; img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const canvas = document.createElement('canvas'); canvas.width = W * scale; canvas.height = H * scale
  const g = canvas.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(small, 0, 0, canvas.width, canvas.height)
  const unit = canvas.width / 11
  const X = (a: number) => (a + 5.5) * unit, Z = (b: number) => (b + 6) * unit
  // Engraved grid: dark groove with a light lip below it.
  const grid = (style: string, width: number, dy: number) => {
    g.strokeStyle = style; g.lineWidth = width; g.lineCap = 'round'
    g.beginPath()
    for (let i = -5; i <= 5; i++) { g.moveTo(X(i), Z(-5.5) + dy); g.lineTo(X(i), Z(5.5) + dy) }
    for (let j = -5.5; j <= 5.5; j++) { g.moveTo(X(-5), Z(j) + dy); g.lineTo(X(5), Z(j) + dy) }
    g.stroke()
  }
  grid('rgba(255,244,214,.22)', unit * .022, unit * .012)
  grid('rgba(34,40,24,.55)', unit * .02, 0)
  for (let i = -5; i <= 5; i++) for (let j = -5.5; j <= 5.5; j++) {
    g.fillStyle = 'rgba(34,40,24,.5)'
    g.beginPath(); g.arc(X(i), Z(j), unit * .045, 0, Math.PI * 2); g.fill()
    g.strokeStyle = 'rgba(255,244,214,.25)'; g.lineWidth = unit * .012
    g.beginPath(); g.arc(X(i), Z(j), unit * .085, 0, Math.PI * 2); g.stroke()
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  return tex
}

/** Shore-distance map for the water shader: 0 at the waterline, 1 in deep water. */
export function depthTexture(): T.DataTexture {
  const W = 220, H = 240, data = new Uint8Array(W * H * 4)
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const a = (px + .5) / W * 11 - 5.5, b = (py + .5) / H * 12 - 6
    const d = T.MathUtils.clamp(-surf(a, b) * 2.4, 0, 1)
    const o = ((H - 1 - py) * W + px) * 4
    data[o] = d * 255; data[o + 1] = fbm(a * 3, b * 3) * 255; data[o + 2] = 0; data[o + 3] = 255
  }
  const tex = new T.DataTexture(data, W, H)
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

export function woodTexture(): T.CanvasTexture {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')!, img = g.createImageData(S, S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const warp = fbm(x / 90, y / 25, 3) * 6
    const ring = Math.sin((y / S) * 70 + warp * 2.2) * .5 + .5
    const fine = noise(x / 3, y / 1.2)
    const v = .55 + ring * .3 + fine * .15
    const o = (y * S + x) * 4
    img.data[o] = 92 * v; img.data[o + 1] = 56 * v; img.data[o + 2] = 34 * v; img.data[o + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}

/** A strip of engraved brass coordinate labels. */
export function labelTexture(labels: string[], vertical: boolean): T.CanvasTexture {
  const long = 128, short = 80, c = document.createElement('canvas')
  c.width = vertical ? short : long * labels.length
  c.height = vertical ? long * labels.length : short
  const g = c.getContext('2d')!
  g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = '700 54px "Segoe UI", sans-serif'
  labels.forEach((l, i) => {
    const cx = vertical ? short / 2 : long * (i + .5), cy = vertical ? long * (i + .5) : short / 2
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(l, cx + 3, cy + 4)
    const grad = g.createLinearGradient(0, cy - 28, 0, cy + 28)
    grad.addColorStop(0, '#ffe7a8'); grad.addColorStop(.5, '#d6a24f'); grad.addColorStop(1, '#8c5d22')
    g.fillStyle = grad; g.fillText(l, cx, cy)
  })
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

export function tableTexture(): T.CanvasTexture {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')!, img = g.createImageData(S, S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = fbm(x / 60, y / 60, 3) * .5 + noise(x / 1.5, y / 1.5) * .12
    const r = Math.hypot(x / S - .5, y / S - .5) * 2
    const v = (.75 + n * .5) * (1 - T.MathUtils.smoothstep(r, .2, .95) * .85)
    const o = (y * S + x) * 4
    img.data[o] = 34 * v; img.data[o + 1] = 52 * v; img.data[o + 2] = 50 * v; img.data[o + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Soft sprite textures used by particles and decals. */
export function spriteTexture(kind: 'glow' | 'smoke' | 'scorch'): T.CanvasTexture {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')!, img = g.createImageData(S, S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + .5) / S * 2 - 1, v = (y + .5) / S * 2 - 1, r = Math.hypot(u, v)
    let a: number
    if (kind === 'glow') a = Math.pow(Math.max(0, 1 - r), 2.2)
    else if (kind === 'smoke') {
      const n = fbm(u * 3.2 + 3, v * 3.2, 5), m = fbm(u * 7 - 5, v * 7 + 2, 3)
      a = T.MathUtils.clamp((1 - r * (1.25 - n * .8)) * 1.9, 0, 1) * (.35 + n * .7 + m * .25) * (1 - T.MathUtils.smoothstep(r, .55, .98))
    } else {
      const n = fbm(u * 3, v * 3, 3)
      a = T.MathUtils.clamp((1 - r * (1.2 - n * .6)) * 1.3, 0, 1) * .9 * (1 - T.MathUtils.smoothstep(r, .6, .98))
    }
    const o = (y * S + x) * 4
    const l = kind === 'scorch' ? 18 : 255
    img.data[o] = l; img.data[o + 1] = l; img.data[o + 2] = l; img.data[o + 3] = T.MathUtils.clamp(a, 0, 1) * 255
  }
  g.putImageData(img, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

export type MarkKind = 'move' | 'hit' | 'fire' | 'board' | 'crash' | 'select' | 'check' | 'recent' | 'zone' | 'hover'
/** Ground decal for move targets and selection states. White so the material colour tints it. */
export function markTexture(kind: MarkKind): T.CanvasTexture {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')!
  g.translate(S / 2, S / 2)
  g.strokeStyle = g.fillStyle = '#fff'
  g.lineCap = 'round'
  const ring = (r: number, w: number, alpha = 1) => { g.globalAlpha = alpha; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1 }
  const glow = (r: number, alpha: number) => {
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, r)
    grad.addColorStop(0, `rgba(255,255,255,${alpha})`); grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'
  }
  switch (kind) {
    case 'move':
      glow(60, .35); g.beginPath(); g.arc(0, 0, 18, 0, Math.PI * 2); g.fill(); ring(44, 6, .8); break
    case 'hit':
      glow(120, .25); ring(92, 9)
      for (let k = 0; k < 4; k++) {
        g.save(); g.rotate(k * Math.PI / 2); g.lineWidth = 12
        g.beginPath(); g.moveTo(-22, -118); g.lineTo(0, -88); g.lineTo(22, -118); g.stroke(); g.restore()
      }
      break
    case 'fire':
      glow(110, .25); ring(80, 8); ring(40, 5)
      for (let k = 0; k < 4; k++) { g.save(); g.rotate(k * Math.PI / 2); g.lineWidth = 9; g.beginPath(); g.moveTo(0, -120); g.lineTo(0, -58); g.stroke(); g.restore() }
      break
    case 'board':
      glow(90, .3); ring(70, 8); g.lineWidth = 14
      g.beginPath(); g.moveTo(-34, 0); g.lineTo(34, 0); g.moveTo(0, -34); g.lineTo(0, 34); g.stroke(); break
    case 'crash':
      glow(100, .3); ring(76, 8); g.lineWidth = 14
      g.beginPath(); g.moveTo(-36, -36); g.lineTo(36, 36); g.moveTo(36, -36); g.lineTo(-36, 36); g.stroke(); break
    case 'select':
      glow(126, .3); g.lineWidth = 10
      for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(0, 0, 112, k * Math.PI / 4 + .12, (k + 1) * Math.PI / 4 - .12); g.stroke() }
      break
    case 'check':
      glow(126, .55); ring(108, 14); break
    case 'recent':
      ring(104, 6, .7); break
    case 'hover':
      ring(110, 5, .9); break
    case 'zone':
      glow(128, .9); break
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
