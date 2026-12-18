// Procedural audio: everything is synthesised with Web Audio, so there are no sound files.
// Buses: sfx / music / ambience → master → compressor → speakers, with a shared reverb send.

let ctx: AudioContext | undefined
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, ambBus: GainNode, reverbSend: GainNode, duckGain: GainNode
let noiseBuffer: AudioBuffer
let analyser: AnalyserNode | undefined
let tension = 0

const setting = (key: string, fallback: number) => Number(localStorage.getItem(key) ?? fallback) / 100
const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clampPan = (p: number) => Math.max(-1, Math.min(1, p))

function impulse(seconds: number, decay: number) {
  const c = ctx!, len = Math.floor(c.sampleRate * seconds), buf = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
  }
  return buf
}

function init() {
  const c = new AudioContext()
  ctx = c
  const comp = c.createDynamicsCompressor()
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .25
  master = c.createGain(); master.gain.value = .9
  analyser = c.createAnalyser(); analyser.fftSize = 2048
  master.connect(comp).connect(c.destination)
  comp.connect(analyser)
  const reverb = c.createConvolver(); reverb.buffer = impulse(2.6, 2.8)
  const wet = c.createGain(); wet.gain.value = .32
  reverb.connect(wet).connect(master)
  reverbSend = c.createGain(); reverbSend.connect(reverb)
  sfxBus = c.createGain(); sfxBus.connect(master); sfxBus.connect(reverbSend)
  duckGain = c.createGain(); duckGain.connect(master); duckGain.connect(reverbSend)
  musicBus = c.createGain(); musicBus.connect(duckGain)
  ambBus = c.createGain(); ambBus.connect(master)
  noiseBuffer = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)
  const d = noiseBuffer.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  applyVolumes()
  setInterval(applyVolumes, 250)
  ambience()
  music()
}
function applyVolumes() {
  if (!ctx) return
  const t = ctx.currentTime
  sfxBus.gain.setTargetAtTime(setting('sfx', 65) * 1.1, t, .05)
  musicBus.gain.setTargetAtTime(setting('music', 25) * .9, t, .2)
  ambBus.gain.setTargetAtTime(setting('air', 20) * 1.4, t, .2)
  tension = document.body.classList.contains('alert') ? 1 : 0
}
/** Must be called from a user gesture at least once; safe to call repeatedly. */
export function unlock() {
  if (!ctx) init()
  if (ctx!.state !== 'running') void ctx!.resume()
}
/** Lower the music briefly under big explosions. */
function duck(seconds: number) {
  if (!ctx) return
  const t = ctx.currentTime
  duckGain.gain.cancelScheduledValues(t)
  duckGain.gain.setTargetAtTime(.35, t, .03)
  duckGain.gain.setTargetAtTime(1, t + seconds, .6)
}

// ---------------------------------------------------------------- primitives
type Out = {pan?: number, bus?: AudioNode, delay?: number}
function voice(peak: number, attack: number, decay: number, {pan = 0, bus = sfxBus, delay = 0}: Out) {
  const c = ctx!, t = c.currentTime + delay
  const g = c.createGain(), p = c.createStereoPanner()
  p.pan.value = clampPan(pan)
  g.gain.setValueAtTime(.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(.0001, t + attack + decay)
  g.connect(p).connect(bus)
  return {g, t, end: t + attack + decay + .05}
}
function noise(type: BiquadFilterType, f0: number, f1: number, peak: number, attack: number, decay: number, out: Out = {}, q = 1) {
  if (!ctx) return
  const {g, t, end} = voice(peak, attack, decay, out)
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter()
  src.buffer = noiseBuffer; f.type = type; f.Q.value = q
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), end)
  src.connect(f).connect(g)
  src.start(t, Math.random() * 2); src.stop(end)
}
function tone(type: OscillatorType, f0: number, f1: number, peak: number, attack: number, decay: number, out: Out = {}, cutoff = 0) {
  if (!ctx) return
  const {g, t, end} = voice(peak, attack, decay, out)
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), end)
  if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; o.connect(f).connect(g) } else o.connect(g)
  o.start(t); o.stop(end)
}
/** A sustained sound with a shaped envelope; `shape(k)` gives 0..1 over its life. */
function sustained(build: (c: AudioContext, into: AudioNode, t: number, end: number) => void, peak: number, dur: number, out: Out = {}) {
  if (!ctx) return
  const c = ctx, t = c.currentTime + (out.delay ?? 0), end = t + dur
  const g = c.createGain(), p = c.createStereoPanner()
  p.pan.value = clampPan(out.pan ?? 0)
  g.gain.setValueAtTime(.0001, t)
  const attack = Math.min(.25, dur * .25)
  g.gain.linearRampToValueAtTime(peak, t + attack)
  g.gain.setValueAtTime(peak, Math.min(end - .05, Math.max(t + attack + .01, end - .35)))
  g.gain.exponentialRampToValueAtTime(.0001, end)
  g.connect(p).connect(out.bus ?? sfxBus)
  build(c, g, t, end)
}

// ---------------------------------------------------------------- weapons & impacts
export const sfx = {
  cannon(pan: number, size = 1) {
    if (!ctx) return
    tone('sine', 150, 38, .95 * size, .004, .45 * size, {pan})
    noise('lowpass', 4200, 260, .8 * size, .003, .6 * size, {pan})
    noise('highpass', 5000, 3000, .35, .001, .05, {pan})
    noise('lowpass', 900, 120, .25 * size, .02, 1.4 * size, {pan, delay: .05})
  },
  bigGun(pan: number) {
    sfx.cannon(pan, 1.35)
    tone('sine', 70, 28, .9, .005, 1.1, {pan})
  },
  explosion(pan: number, size = 1, water = false) {
    if (!ctx) return
    duck(1.4)
    tone('sine', 95, 24, 1 * Math.min(1.3, size), .006, 1.3 * size, {pan})
    noise('lowpass', 2400, 90, .95 * Math.min(1.3, size), .005, 1.8 * size, {pan})
    noise('bandpass', 700, 200, .35, .01, .9 * size, {pan}, .8)
    for (let i = 0; i < 10 * size; i++) noise('highpass', rand(2500, 6000), 1500, rand(.05, .16), .001, rand(.03, .08), {pan: pan + rand(-.3, .3), delay: rand(.08, 1.1)})
    if (water) {
      noise('bandpass', 1400, 300, .5, .02, 1.2, {pan}, .7)
      for (let i = 0; i < 8; i++) tone('sine', rand(900, 1600), rand(300, 500), .05, .002, .12, {pan, delay: rand(.4, 1.2)})
    }
  },
  ricochet(pan: number, water = false) {
    if (water) noise('bandpass', 1800, 600, .12, .002, .15, {pan}, 1.2)
    else noise('bandpass', rand(1500, 2600), 700, .14, .001, .08, {pan}, 2)
  },
  machineGun(pan: number) {
    noise('bandpass', 2200, 900, .8, .001, .06, {pan}, .9)
    tone('square', 240, 70, .16, .001, .05, {pan}, 1600)
  },
  rifle(pan: number) {
    noise('highpass', 1800, 900, .42, .001, .1, {pan})
    tone('triangle', 420, 120, .12, .001, .06, {pan})
  },
  flak(pan: number) {
    noise('bandpass', 1500, 500, .55, .001, .09, {pan}, .7)
    tone('sine', 160, 60, .35, .002, .12, {pan})
  },
  missile(pan: number, dur: number) {
    if (!ctx) return
    noise('lowpass', 2200, 300, .45, .005, .35, {pan})
    sustained((c, into, t, end) => {
      const src = c.createBufferSource(), f = c.createBiquadFilter()
      src.buffer = noiseBuffer; src.loop = true; f.type = 'bandpass'; f.Q.value = 1.4
      f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(2600, t + dur * .6); f.frequency.exponentialRampToValueAtTime(900, end)
      src.connect(f).connect(into); src.start(t); src.stop(end)
    }, .75, dur + .2, {pan})
  },
  whistle(pan: number, dur: number) {
    if (!ctx) return
    sustained((c, into, t, end) => {
      const o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain()
      o.type = 'sine'; o.frequency.setValueAtTime(2300, t); o.frequency.exponentialRampToValueAtTime(650, end)
      lfo.frequency.value = 18; lg.gain.value = 25; lfo.connect(lg).connect(o.frequency)
      o.connect(into); o.start(t); o.stop(end); lfo.start(t); lfo.stop(end)
    }, .09, dur, {pan})
  },
  bombDrop(pan: number) { sfx.whistle(pan, .55) },
  launchThump(pan: number) { tone('sine', 120, 50, .5, .003, .25, {pan}); noise('lowpass', 1500, 200, .4, .002, .3, {pan}) },

  // ---------------------------------------------------------------- movement
  engine(kind: string, pan: number, dur: number) {
    if (!ctx || dur <= 0) return
    const base = kind === 'tank' ? 42 : kind === 'artillery' ? 55 : kind === 'ship' ? 34 : 62
    sustained((c, into, t, end) => {
      const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter()
      o1.type = 'sawtooth'; o2.type = 'square'
      o1.frequency.setValueAtTime(base, t); o1.frequency.linearRampToValueAtTime(base * 1.45, t + dur * .4); o1.frequency.linearRampToValueAtTime(base * 1.05, end)
      o2.frequency.setValueAtTime(base * 1.01, t); o2.frequency.linearRampToValueAtTime(base * 1.47, t + dur * .4); o2.frequency.linearRampToValueAtTime(base, end)
      f.type = 'lowpass'; f.frequency.value = kind === 'ship' ? 260 : 520; f.Q.value = 2
      // Track clatter / engine chug as amplitude modulation.
      const lfo = c.createOscillator(), depth = c.createGain(), amp = c.createGain()
      lfo.frequency.value = kind === 'tank' ? 11 : kind === 'ship' ? 3 : 7; depth.gain.value = .35; amp.gain.value = .65
      lfo.connect(depth).connect(amp.gain)
      o1.connect(f); o2.connect(f); f.connect(amp).connect(into)
      for (const o of [o1, o2, lfo]) { o.start(t); o.stop(end) }
      if (kind === 'ship') {
        const w = c.createBufferSource(), wf = c.createBiquadFilter(), wg = c.createGain()
        w.buffer = noiseBuffer; w.loop = true; wf.type = 'lowpass'; wf.frequency.value = 700; wg.gain.value = .6
        w.connect(wf).connect(wg).connect(into); w.start(t, rand(0, 2)); w.stop(end)
      }
    }, kind === 'tank' ? .2 : .16, dur, {pan})
    if (kind === 'tank') for (let s = .1; s < dur - .1; s += .11) noise('bandpass', 1300, 700, .05, .001, .04, {pan, delay: s}, 3)
  },
  steps(pan: number, dur: number) {
    for (let s = 0; s < dur; s += .15) noise('bandpass', rand(700, 1100), 400, .16, .002, .05, {pan: pan + rand(-.1, .1), delay: s}, 1.5)
  },
  servo(pan: number, dur: number) {
    if (!ctx || dur <= 0) return
    sustained((c, into, t, end) => {
      const o = c.createOscillator(), f = c.createBiquadFilter()
      o.type = 'square'; o.frequency.setValueAtTime(110, t); o.frequency.linearRampToValueAtTime(150, end)
      f.type = 'lowpass'; f.frequency.value = 700
      o.connect(f).connect(into); o.start(t); o.stop(end)
    }, .05, dur, {pan})
  },
  jet(pan: number, dur: number) {
    if (!ctx) return
    sustained((c, into, t, end) => {
      const src = c.createBufferSource(), f = c.createBiquadFilter()
      src.buffer = noiseBuffer; src.loop = true; f.type = 'bandpass'; f.Q.value = .9
      f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(1800, t + dur * .35); f.frequency.exponentialRampToValueAtTime(500, end)
      const o = c.createOscillator(), of = c.createBiquadFilter(), og = c.createGain()
      o.type = 'sawtooth'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(520, t + dur * .35); o.frequency.exponentialRampToValueAtTime(240, end)
      of.type = 'lowpass'; of.frequency.value = 1400; og.gain.value = .25
      src.connect(f).connect(into); o.connect(of).connect(og).connect(into)
      src.start(t, rand(0, 2)); src.stop(end); o.start(t); o.stop(end)
    }, .75, dur, {pan})
  },
  splash(pan: number) { noise('bandpass', 1200, 300, .3, .01, .5, {pan}, .8) },
  crash(pan: number) {
    noise('bandpass', 3000, 400, .3, .01, .7, {pan}, .6)
    tone('sawtooth', 600, 90, .12, .01, .8, {pan}, 1200)
  },

  // ---------------------------------------------------------------- interface
  select() { tone('sine', 620, 930, .22, .004, .09, {bus: sfxBus}); tone('triangle', 1240, 1860, .06, .004, .07) },
  deselect() { tone('sine', 700, 450, .15, .004, .08) },
  hover() { tone('sine', 1500, 1500, .025, .002, .03) },
  confirm() { tone('triangle', 440, 440, .16, .005, .12); tone('triangle', 660, 660, .14, .005, .16, {delay: .07}) },
  turn() {
    for (const [i, f] of [523.25, 659.25].entries()) tone('sine', f, f, .1, .01, .45, {delay: i * .09})
  },
  check() {
    for (let i = 0; i < 3; i++) { tone('square', 880, 880, .07, .005, .09, {delay: i * .16}, 2400); tone('square', 660, 660, .05, .005, .07, {delay: i * .16 + .08}, 2400) }
  },
  promote() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone('triangle', f, f, .14, .01, .5, {delay: i * .08})) },
  victory() {
    const notes = [392, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.5]
    notes.forEach((f, i) => { tone('sawtooth', f, f, .07, .01, .35, {delay: i * .14}, 2200); tone('triangle', f / 2, f / 2, .1, .01, .4, {delay: i * .14}) })
  },
  invalid() { tone('square', 180, 140, .08, .003, .12, {}, 900) },
}

// ---------------------------------------------------------------- ambience: wind, birds, distant rumble
function ambience() {
  const c = ctx!
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  src.buffer = noiseBuffer; src.loop = true; f.type = 'lowpass'; f.frequency.value = 380; g.gain.value = .18
  src.connect(f).connect(g).connect(ambBus); src.start()
  const lfo = c.createOscillator(), lg = c.createGain()
  lfo.frequency.value = .07; lg.gain.value = 160; lfo.connect(lg).connect(f.frequency); lfo.start()
  setInterval(() => {
    if (!ctx || document.hidden) return
    const night = document.body.dataset.time === '2'
    if (Math.random() < (night ? .15 : .35)) {
      // Bird chirp (crickets at night).
      const base = night ? 4200 : rand(2400, 3800), n = Math.floor(rand(2, 5))
      for (let i = 0; i < n; i++) tone('sine', base, base * (night ? 1 : rand(1.2, 1.5)), night ? .012 : .025, .005, .07, {bus: ambBus, pan: rand(-.8, .8), delay: i * (night ? .06 : .11)})
    }
    if (Math.random() < .08) noise('lowpass', 160, 60, .12, .6, 2.5, {bus: ambBus, pan: rand(-1, 1)})
  }, 1500)
}

// ---------------------------------------------------------------- music: slow martial theme
function music() {
  const c = ctx!
  const bpm = 76, beat = 60 / bpm
  // D minor: Dm – Bb – F – C, then Dm – Gm – Bb – A
  const chords = [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55], [50, 53, 57], [43, 46, 50], [46, 50, 53], [45, 49, 52]]
  const melody = [69, 0, 67, 65, 62, 0, 65, 67, 69, 0, 72, 70, 69, 67, 65, 0, 62, 0, 65, 67, 70, 69, 67, 65, 64, 0, 62, 0, 61, 0, 0, 0]
  const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
  let next = c.currentTime + .3, step = 0
  const pad = (notes: number[], t: number, len: number) => {
    const g = c.createGain(), f = c.createBiquadFilter()
    f.type = 'lowpass'; f.frequency.value = 700 + tension * 500; f.Q.value = .7
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.05, t + 1.2); g.gain.setValueAtTime(.05, t + len - .8); g.gain.linearRampToValueAtTime(.0001, t + len + .3)
    g.connect(f).connect(musicBus)
    for (const n of notes) for (const det of [-7, 7]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det
      o.connect(g); o.start(t); o.stop(t + len + .4)
    }
  }
  const pluck = (m: number, t: number, peak: number) => {
    const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter()
    o.type = 'triangle'; o.frequency.value = hz(m); f.type = 'lowpass'; f.frequency.value = 2200
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + beat * 1.6)
    o.connect(f).connect(g).connect(musicBus); o.start(t); o.stop(t + beat * 1.7)
  }
  const drum = (t: number, kind: 'kick' | 'snare' | 'roll') => {
    if (kind === 'kick') {
      const o = c.createOscillator(), g = c.createGain()
      o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + .25)
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.32, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + .4)
      o.connect(g).connect(musicBus); o.start(t); o.stop(t + .45)
    } else {
      const hits = kind === 'roll' ? 4 : 1
      for (let i = 0; i < hits; i++) {
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), at = t + i * beat / 4
        s.buffer = noiseBuffer; f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = .8
        const peak = (kind === 'roll' ? .05 + i * .02 : .11)
        g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(peak, at + .003); g.gain.exponentialRampToValueAtTime(.0001, at + .14)
        s.connect(f).connect(g).connect(musicBus); s.start(at, rand(0, 2)); s.stop(at + .16)
      }
    }
  }
  setInterval(() => {
    if (!ctx) return
    // Don't pile up notes while the tab is hidden.
    if (next < c.currentTime - 1) next = c.currentTime + .1
    while (next < c.currentTime + 1.2) {
      const bar = Math.floor(step / 4), inBar = step % 4
      if (inBar === 0) pad(chords[bar % chords.length], next, beat * 4)
      const root = chords[bar % chords.length][0] - 12
      pluck(root, next, inBar === 0 ? .09 : .05)
      if (inBar === 0 || inBar === 2) drum(next, 'kick')
      if (inBar === 1 || inBar === 3) drum(next, tension && inBar === 3 ? 'roll' : 'snare')
      if (bar % 8 === 7 && inBar === 3) drum(next, 'roll')
      const m = melody[step % melody.length]
      if (m && step >= 32) pluck(m, next, .045)
      next += beat * (tension ? .8 : 1); step++
    }
  }, 200)
}

/** Current output level (RMS, 0..1). Used by tests to confirm sound is actually playing. */
export function level() {
  if (!analyser) return 0
  const d = new Float32Array(analyser.fftSize)
  analyser.getFloatTimeDomainData(d)
  return Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length)
}
export const state = () => ctx?.state ?? 'none'
