// All race sound, synthesized live with the Web Audio API (no audio files).
//   - every car type has its own engine voice: idle at the line, revs and gear
//     shifts while running, a tyre chirp at launch
//   - Santa's sleigh: jingle bells and hoof beats in time with the gallop, "Ho ho ho!"
//   - each track has its own ambience: F1 crowd, city traffic, forest birds and
//     wind, Christmas wind with a music-box "Jingle Bells" (public domain)
//   - boats: outboards, inboard V8s, a jet ski, an offshore racer, a turbine
//     hydroplane, all with hull wash; the gondola is rowed (oar strokes)
//   - Venice bells and lapping water, Amazon insects, frogs, macaws and
//     howler monkeys, creaking ice on the frozen river
//   - countdown beeps, cheers and a finish chime
import { FINISH_X } from './world.js'

const PREF_KEY = 'typerush:sound'
let enabled = localStorage.getItem(PREF_KEY) !== '0'

let ac = null
let master = null
let carBus = null
let envBus = null
const buffers = {}

function audio() {
  if (ac) return ac
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ac = new AC()
  const comp = ac.createDynamicsCompressor()
  comp.threshold.value = -14
  comp.ratio.value = 4
  master = ac.createGain()
  master.gain.value = enabled ? 0.9 : 0
  master.connect(comp).connect(ac.destination)
  carBus = ac.createGain()
  carBus.gain.value = 0.8
  carBus.connect(master)
  envBus = ac.createGain()
  envBus.gain.value = 0.7
  envBus.connect(master)
  return ac
}

export const soundEnabled = () => enabled
export function setSoundEnabled(on) {
  enabled = on
  localStorage.setItem(PREF_KEY, on ? '1' : '0')
  if (ac) master.gain.setTargetAtTime(on ? 0.9 : 0, ac.currentTime, 0.05)
  if (on) unlockSound()
}
/** Browsers only start audio after a click or key press: call this from one. */
export function unlockSound() {
  const a = audio()
  if (a && a.state === 'suspended') a.resume()
}

// ---------------------------------------------------------------- building blocks
function noiseBuffer(kind) {
  if (buffers[kind]) return buffers[kind]
  const len = ac.sampleRate * 2
  const buf = ac.createBuffer(1, len, ac.sampleRate)
  const d = buf.getChannelData(0)
  let last = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (kind === 'brown') {
      last = (last + 0.02 * w) / 1.02
      d[i] = last * 3.5
    } else d[i] = w
  }
  return (buffers[kind] = buf)
}

function noise(kind = 'white') {
  const src = ac.createBufferSource()
  src.buffer = noiseBuffer(kind)
  src.loop = true
  src.loopStart = Math.random()
  return src
}

function filter(type, freq, q = 0.7) {
  const f = ac.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  return f
}

function gain(v = 0) {
  const g = ac.createGain()
  g.gain.value = v
  return g
}

function panner(p = 0) {
  if (!ac.createStereoPanner) return gain(1)
  const n = ac.createStereoPanner()
  n.pan.value = Math.max(-1, Math.min(1, p))
  return n
}

/** Attack / hold / release envelope on a gain param. */
function envelope(param, t, peak, a, hold, r) {
  param.setValueAtTime(0.0001, t)
  param.linearRampToValueAtTime(peak, t + a)
  param.setValueAtTime(peak, t + a + hold)
  param.exponentialRampToValueAtTime(0.0001, t + a + hold + r)
  return t + a + hold + r
}

function tone({ t, type = 'sine', freq, to, dur, vol, pan = 0, a = 0.005, out = envBus, lp }) {
  const o = ac.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  const g = gain()
  const end = envelope(g.gain, t, vol, a, 0, dur)
  const chain = lp ? o.connect(filter('lowpass', lp)) : o
  chain.connect(g).connect(panner(pan)).connect(out)
  o.start(t)
  o.stop(end + 0.05)
}

function burst({ t, dur, vol, type = 'bandpass', freq = 1000, q = 1, pan = 0, a = 0.005, out = envBus, kind = 'white', sweep }) {
  const n = noise(kind)
  const f = filter(type, freq, q)
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur)
  const g = gain()
  const end = envelope(g.gain, t, vol, a, 0, dur)
  n.connect(f).connect(g).connect(panner(pan)).connect(out)
  n.start(t)
  n.stop(end + 0.05)
}

// ---------------------------------------------------------------- engines
// idle/max: firing frequency in Hz; gears: speed (m/s) where each gear starts.
const ENGINES = {
  hatch: { idle: 28, max: 118, waves: ['square', 'sawtooth'], ratio: 2, mix: [0.45, 0.3], cut: [450, 2300], q: 1.6, rumble: 0.1, lope: 0, gears: [0, 7, 13, 19, 26], vol: 0.5 },
  sedan: { idle: 24, max: 92, waves: ['sawtooth', 'triangle'], ratio: 1.5, mix: [0.4, 0.5], cut: [320, 1400], q: 0.8, rumble: 0.08, lope: 0, gears: [0, 8, 15, 23], vol: 0.48 },
  muscle: { idle: 19, max: 82, waves: ['sawtooth', 'sawtooth'], ratio: 0.5, mix: [0.55, 0.45], cut: [240, 1600], q: 2.2, rumble: 0.38, lope: 0.6, gears: [0, 9, 17, 26], vol: 0.7 },
  sports: { idle: 32, max: 150, waves: ['sawtooth', 'square'], ratio: 2, mix: [0.45, 0.22], cut: [600, 3300], q: 3.2, rumble: 0.12, lope: 0.12, gears: [0, 7, 13, 19, 25, 31], vol: 0.52 },
  super: { idle: 40, max: 205, waves: ['sawtooth', 'sawtooth'], ratio: 2.01, mix: [0.4, 0.35], cut: [800, 4600], q: 4, rumble: 0.1, lope: 0, gears: [0, 6, 11, 16, 21, 26, 31], vol: 0.5 },
  // boats: one long "gear", so the revs climb smoothly with speed; water adds hull wash
  dinghy: { idle: 30, max: 140, waves: ['square', 'sawtooth'], ratio: 2, mix: [0.35, 0.25], cut: [500, 2600], q: 2.5, rumble: 0.05, lope: 0, gears: [0, 26], vol: 0.42, water: 1 },
  runabout: { idle: 20, max: 78, waves: ['sawtooth', 'sawtooth'], ratio: 0.5, mix: [0.5, 0.4], cut: [200, 1300], q: 1.5, rumble: 0.32, lope: 0.5, gears: [0, 28], vol: 0.6, water: 1 },
  jetski: { idle: 38, max: 175, waves: ['sawtooth', 'square'], ratio: 2, mix: [0.4, 0.2], cut: [700, 3800], q: 3, rumble: 0.08, lope: 0, gears: [0, 24], vol: 0.45, water: 1.3 },
  offshore: { idle: 18, max: 92, waves: ['sawtooth', 'sawtooth'], ratio: 0.5, mix: [0.55, 0.45], cut: [250, 1900], q: 2.4, rumble: 0.45, lope: 0.5, gears: [0, 14, 28], vol: 0.72, water: 1.2 },
  hydroplane: { idle: 110, max: 430, waves: ['sawtooth', 'triangle'], ratio: 1.5, mix: [0.3, 0.3], cut: [1200, 6000], q: 6, rumble: 0.2, lope: 0, gears: [0, 30], vol: 0.38, water: 1.5 },
  formula: { idle: 72, max: 410, waves: ['sawtooth', 'square'], ratio: 2, mix: [0.33, 0.2], cut: [1300, 7000], q: 5, rumble: 0.06, lope: 0, gears: [0, 5, 9, 13, 17, 21, 25, 29], vol: 0.42 },
}

class Engine {
  constructor(type) {
    const p = (this.p = ENGINES[type] || ENGINES.hatch)
    this.rpm = 0.08
    this.out = gain(0)
    this.pan = panner(0)
    this.out.connect(this.pan).connect(carBus)
    this.filter = filter('lowpass', p.cut[0], p.q)
    this.lopeGain = gain(1)
    this.filter.connect(this.lopeGain).connect(this.out)
    this.oscs = p.waves.map((w, i) => {
      const o = ac.createOscillator()
      o.type = w
      o.frequency.value = p.idle * (i ? p.ratio : 1)
      o.detune.value = i ? 7 : 0
      const g = gain(p.mix[i])
      o.connect(g).connect(this.filter)
      o.start()
      return o
    })
    // uneven firing: the V8 "lope"
    if (p.lope) {
      this.lfo = ac.createOscillator()
      this.lfo.frequency.value = p.idle / 2
      const depth = gain(p.lope * 0.5)
      this.lfo.connect(depth).connect(this.lopeGain.gain)
      this.lfo.start()
    }
    this.rumbleSrc = noise('brown')
    this.rumbleGain = gain(p.rumble)
    this.rumbleSrc.connect(filter('lowpass', 160)).connect(this.rumbleGain).connect(this.out)
    this.rumbleSrc.start()
    if (p.water) {
      // water rushing past the hull
      this.washSrc = noise('white')
      this.washGain = gain(0)
      this.washSrc.connect(filter('bandpass', 900, 0.5)).connect(this.washGain).connect(this.out)
      this.washSrc.start()
    }
  }

  /** speed in m/s, accel in m/s², vol 0..1, pan -1..1, rev: idle throttle blips */
  set(speed, accel, vol, pan, rev = 0) {
    const p = this.p
    let target
    if (speed < 0.6) target = 0.08 + rev
    else {
      let g = 0
      while (g < p.gears.length - 1 && speed >= p.gears[g + 1]) g++
      const lo = p.gears[g]
      const hi = p.gears[g + 1] ?? lo + 6
      const frac = Math.min(1, (speed - lo) / (hi - lo))
      target = g === 0 ? 0.1 + frac * 0.85 : 0.4 + frac * 0.58
    }
    // a gear shift drops the revs at once; climbing is smoothed
    this.rpm = target < this.rpm - 0.15 ? target : this.rpm + (target - this.rpm) * 0.18
    const t = ac.currentTime
    const f = p.idle + this.rpm * (p.max - p.idle)
    this.oscs.forEach((o, i) => o.frequency.setTargetAtTime(f * (i ? p.ratio : 1), t, 0.03))
    if (this.lfo) this.lfo.frequency.setTargetAtTime(f / 2, t, 0.05)
    const load = Math.max(0, Math.min(1, accel / 8))
    this.filter.frequency.setTargetAtTime(p.cut[0] + (p.cut[1] - p.cut[0]) * (this.rpm * 0.7 + load * 0.3), t, 0.04)
    this.out.gain.setTargetAtTime(vol * p.vol * (0.55 + this.rpm * 0.35 + load * 0.25), t, 0.05)
    if (this.washGain) this.washGain.gain.setTargetAtTime(0.35 * p.water * Math.min(1, speed / 18), t, 0.1)
    if (this.pan.pan) this.pan.pan.setTargetAtTime(pan, t, 0.1)
  }

  stop() {
    const t = ac.currentTime
    this.out.gain.setTargetAtTime(0, t, 0.08)
    for (const o of [...this.oscs, this.lfo, this.rumbleSrc, this.washSrc]) o?.stop(t + 0.5)
    setTimeout(() => this.pan.disconnect(), 700)
  }
}

// ---------------------------------------------------------------- Santa's sleigh
function jingle(t, vol, pan) {
  // a handful of small bells shaken together
  const n = 4 + Math.floor(Math.random() * 3)
  for (let i = 0; i < n; i++) {
    const at = t + Math.random() * 0.07
    const base = 2300 + Math.random() * 900
    for (const [ratio, v, d] of [[1, 1, 0.28], [2.76, 0.45, 0.16], [5.4, 0.25, 0.08]]) {
      tone({ t: at, freq: base * ratio, dur: d, vol: vol * v * 0.06, pan, out: carBus, a: 0.002 })
    }
  }
}

function hoof(t, vol, pan) {
  tone({ t, type: 'sine', freq: 170, to: 70, dur: 0.07, vol: vol * 0.22, pan, out: carBus })
  burst({ t, dur: 0.05, vol: vol * 0.12, type: 'lowpass', freq: 900, pan, out: carBus, kind: 'brown' })
}

function hoHoHo(t, vol, pan) {
  const pitches = [132, 124, 110]
  pitches.forEach((f0, i) => {
    const at = t + i * 0.34
    const dur = i === 2 ? 0.42 : 0.22
    // the breathy "h"
    burst({ t: at - 0.04, dur: 0.08, vol: vol * 0.22, freq: 1500, q: 0.8, pan, out: carBus })
    // the voiced "oh": a buzzy source shaped by two vowel formants
    const src = ac.createOscillator()
    src.type = 'sawtooth'
    src.frequency.setValueAtTime(f0 * 1.04, at)
    src.frequency.linearRampToValueAtTime(f0 * 0.94, at + dur)
    const vib = ac.createOscillator()
    vib.frequency.value = 5.5
    const vibDepth = gain(2.5)
    vib.connect(vibDepth).connect(src.frequency)
    const g = gain()
    const end = envelope(g.gain, at, vol * 0.5, 0.04, dur * 0.6, dur * 0.4 + 0.08)
    const p = panner(pan)
    g.connect(p).connect(carBus)
    for (const [f, q, v] of [[520, 5, 1], [880, 7, 0.55], [2600, 4, 0.12]]) {
      const bp = filter('bandpass', f, q)
      const bg = gain(v)
      src.connect(bp).connect(bg).connect(g)
    }
    src.start(at)
    vib.start(at)
    src.stop(end + 0.05)
    vib.stop(end + 0.05)
  })
}

class Sleigh {
  constructor() {
    this.beat = 0
    this.idleNext = 0
    this.hoNext = 0
  }
  set(speed, vol, pan, running, dt) {
    const t = ac.currentTime
    if (speed > 0.8) {
      // two beats per gallop stride, faster as the reindeer speed up
      this.beat += (1.4 + speed * 0.13) * dt
      if (this.beat >= 1) {
        this.beat -= 1
        jingle(t, vol, pan)
        hoof(t, vol, pan)
        hoof(t + 0.09, vol * 0.7, pan)
      }
      if (running && t > this.hoNext) {
        if (this.hoNext) hoHoHo(t, vol, pan)
        this.hoNext = t + 9 + Math.random() * 6
      }
    } else if (t > this.idleNext) {
      // reindeer shaking their harness while they wait
      if (this.idleNext) jingle(t, vol * 0.6, pan)
      this.idleNext = t + 1.6 + Math.random() * 2.2
    }
  }
  ho(vol, pan) {
    hoHoHo(ac.currentTime + 0.05, vol, pan)
    this.hoNext = ac.currentTime + 8 + Math.random() * 5
  }
  stop() {}
}

// ---------------------------------------------------------------- gondola
/** No engine: an oar stroke (swish and splash), faster as the boat speeds up. */
class Rower {
  constructor() {
    this.beat = 0.6
  }
  set(speed, vol, pan, running, dt) {
    if (!running && speed < 0.5) return
    this.beat += (0.45 + speed * 0.09) * dt
    if (this.beat < 1) return
    this.beat -= 1
    const t = ac.currentTime
    burst({ t, dur: 0.45, vol: 0.09 * vol, freq: 700, q: 0.8, pan, sweep: 300, a: 0.08, out: carBus }) // oar through the water
    burst({ t: t + 0.05, dur: 0.25, vol: 0.06 * vol, type: 'lowpass', freq: 1400, pan, out: carBus }) // splash
    if (Math.random() < 0.3) tone({ t: t + 0.2, type: 'triangle', freq: 140, to: 120, dur: 0.18, vol: 0.02 * vol, pan, lp: 600, out: carBus }) // the forcola creaks
  }
  stop() {}
}

function bell(t, f, vol, pan) {
  // a church bell: inharmonic partials with a long decay
  for (const [r, v, d] of [[0.5, 0.5, 4], [1, 1, 3], [1.2, 0.5, 2.2], [1.5, 0.35, 1.8], [2, 0.3, 1.4], [2.7, 0.15, 0.9]]) {
    tone({ t, freq: f * r, dur: d, vol: vol * v, pan, a: 0.004 })
  }
}

function gull(t, pan) {
  for (let k = 0; k < 3; k++) {
    const at = t + k * 0.22
    tone({ t: at, type: 'sawtooth', freq: 1250, to: 800, dur: 0.18, vol: 0.018, pan, lp: 2600 })
  }
}

function squawk(t, pan) {
  // a macaw: a harsh, noisy cry
  for (let k = 0; k < 2; k++) {
    const at = t + k * 0.3
    tone({ t: at, type: 'sawtooth', freq: 900, to: 650, dur: 0.22, vol: 0.03, pan, lp: 3000 })
    burst({ t: at, dur: 0.2, vol: 0.03, freq: 1800, q: 2, pan })
  }
}

function howler(t, pan) {
  // howler monkeys far away: a deep, rolling roar
  const o = ac.createOscillator()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(110, t)
  o.frequency.linearRampToValueAtTime(150, t + 1.2)
  o.frequency.linearRampToValueAtTime(100, t + 2.6)
  const g = gain()
  const end = envelope(g.gain, t, 0.05, 0.6, 1.2, 0.9)
  o.connect(filter('bandpass', 420, 1.5)).connect(g).connect(panner(pan)).connect(envBus)
  o.start(t)
  o.stop(end)
}

function frog(t, pan) {
  const n = 2 + Math.floor(Math.random() * 3)
  for (let k = 0; k < n; k++) tone({ t: t + k * 0.16, type: 'square', freq: 210, to: 160, dur: 0.07, vol: 0.025, pan, lp: 900 })
}

function iceCreak(t, pan) {
  tone({ t, type: 'sawtooth', freq: 70 + Math.random() * 40, to: 40, dur: 1.2, vol: 0.03, pan, lp: 380, a: 0.2 })
  burst({ t: t + 0.4, dur: 0.06, vol: 0.05, freq: 3200, q: 3, pan }) // a sharp ping in the ice
}

// ---------------------------------------------------------------- ambience
const JINGLE_BELLS = (() => {
  // chorus of "Jingle Bells" (James Lord Pierpont, 1857, public domain); [note, beats]
  const N = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99 }
  const a = 'E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5'
  const b1 = 'E1 D1 D1 E1 D2 G2'
  const b2 = 'G1 G1 F1 D1 C4'
  return [a, b1, a, b2].join(' ').split(' ').map((s) => [N[s[0]], parseFloat(s.slice(1))])
})()

function musicBoxNote(t, f, vol) {
  tone({ t, freq: f, dur: 1.1, vol: vol, a: 0.003 })
  tone({ t, freq: f * 2, dur: 0.5, vol: vol * 0.35, a: 0.002 })
  tone({ t, freq: f * 4.2, dur: 0.15, vol: vol * 0.12, a: 0.001 })
}

function chirp(t, pan) {
  const base = 2200 + Math.random() * 2600
  const notes = 2 + Math.floor(Math.random() * 5)
  for (let i = 0; i < notes; i++) {
    const at = t + i * (0.07 + Math.random() * 0.06)
    tone({ t: at, freq: base * (0.9 + Math.random() * 0.3), to: base * (1.1 + Math.random() * 0.5), dur: 0.06, vol: 0.05, pan })
  }
}

function growl(t, pan) {
  const o = ac.createOscillator()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(75, t)
  o.frequency.linearRampToValueAtTime(58, t + 1.3)
  const rough = ac.createOscillator()
  rough.frequency.value = 23
  const roughDepth = gain(0.5)
  const g = gain()
  rough.connect(roughDepth).connect(g.gain)
  const end = envelope(g.gain, t, 0.16, 0.25, 0.6, 0.6)
  o.connect(filter('lowpass', 420, 2)).connect(g).connect(panner(pan)).connect(envBus)
  burst({ t, dur: 1.3, vol: 0.05, type: 'lowpass', freq: 500, pan, kind: 'brown', a: 0.3 })
  o.start(t)
  rough.start(t)
  o.stop(end)
  rough.stop(end)
}

function horn(t, pan) {
  const f = 380 + Math.random() * 120
  for (const r of [1, 1.26]) tone({ t, type: 'square', freq: f * r, dur: 0.28 + Math.random() * 0.3, vol: 0.025, pan, lp: 1800, a: 0.01 })
}

function siren(t, pan) {
  const o = ac.createOscillator()
  o.type = 'triangle'
  const g = gain()
  for (let k = 0; k < 8; k++) {
    o.frequency.setValueAtTime(650, t + k * 0.55)
    o.frequency.linearRampToValueAtTime(950, t + k * 0.55 + 0.27)
    o.frequency.linearRampToValueAtTime(650, t + k * 0.55 + 0.55)
  }
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(0.025, t + 1.5)
  g.gain.linearRampToValueAtTime(0.0001, t + 4.4)
  o.connect(filter('lowpass', 1500)).connect(g).connect(panner(pan)).connect(envBus)
  o.start(t)
  o.stop(t + 4.5)
}

function cheer(t, vol = 1) {
  burst({ t, dur: 2.4, vol: 0.22 * vol, freq: 1100, q: 0.5, a: 0.35 })
  burst({ t: t + 0.1, dur: 2.0, vol: 0.12 * vol, freq: 2600, q: 0.8, a: 0.3 })
  for (let k = 0; k < 4; k++) {
    const at = t + 0.2 + Math.random() * 1.2
    const f = 1800 + Math.random() * 900
    tone({ t: at, freq: f, to: f * 1.4, dur: 0.35, vol: 0.03 * vol, pan: Math.random() * 2 - 1 }) // whistles
  }
}

class Ambience {
  constructor(theme) {
    this.theme = theme
    this.nodes = []
    this.next = {}
    this.musicAt = 0
    this.musicIdx = 0
    this.out = gain(0)
    this.out.connect(envBus)
    this.out.gain.setTargetAtTime(1, ac.currentTime, 0.6)
    const bed = (kind, type, freq, q, vol, lfoRate = 0, lfoDepth = 0, sweep = 0) => {
      const n = noise(kind)
      const f = filter(type, freq, q)
      const g = gain(vol)
      n.connect(f).connect(g).connect(this.out)
      n.start()
      this.nodes.push(n)
      if (lfoRate) {
        const lfo = ac.createOscillator()
        lfo.frequency.value = lfoRate
        const d = gain(lfoDepth)
        lfo.connect(d).connect(g.gain)
        if (sweep) {
          const s = gain(sweep)
          lfo.connect(s).connect(f.frequency)
        }
        lfo.start()
        this.nodes.push(lfo)
      }
    }
    if (theme === 'f1') {
      bed('white', 'bandpass', 750, 0.6, 0.045, 0.13, 0.015) // grandstand crowd
      bed('brown', 'lowpass', 300, 0.7, 0.05) // distant engines and PA hum
    } else if (theme === 'city') {
      bed('brown', 'lowpass', 220, 0.7, 0.12, 0.07, 0.03) // traffic rumble
      bed('white', 'bandpass', 900, 0.9, 0.012, 0.3, 0.006) // street chatter
    } else if (theme === 'forest') {
      bed('white', 'bandpass', 550, 0.6, 0.035, 0.08, 0.02, 250) // wind in the pines
      bed('white', 'highpass', 5000, 0.5, 0.004) // leaves rustling
    } else if (theme === 'christmas' || theme === 'iceriver') {
      bed('white', 'bandpass', 900, 7, 0.03, 0.06, 0.02, 350) // whistling winter wind
      bed('brown', 'lowpass', 250, 0.7, 0.03)
    } else if (theme === 'venice') {
      bed('brown', 'lowpass', 420, 0.8, 0.06, 0.4, 0.03) // water lapping at the walls
      bed('white', 'bandpass', 1000, 0.8, 0.01, 0.2, 0.005) // people along the canal
    } else if (theme === 'amazon') {
      bed('white', 'bandpass', 5200, 6, 0.02, 11, 0.015) // cicadas and insects
      bed('brown', 'lowpass', 350, 0.7, 0.05, 0.15, 0.02) // the wide river flowing
      bed('white', 'bandpass', 3100, 8, 0.008, 7, 0.006)
    }
  }

  update(t) {
    const due = (k, min, max) => {
      if (!this.next[k]) this.next[k] = t + min * Math.random() + 1
      if (t < this.next[k]) return false
      this.next[k] = t + min + Math.random() * (max - min)
      return true
    }
    const side = () => Math.random() * 1.6 - 0.8
    if (this.theme === 'city') {
      if (due('horn', 5, 13)) horn(t, side())
      if (due('siren', 25, 45)) siren(t, side())
    } else if (this.theme === 'forest') {
      if (due('bird', 0.6, 2.8)) chirp(t, side())
      if (due('bird2', 3, 7)) chirp(t + 0.2, side())
      if (due('pecker', 14, 26)) {
        const n = 8 + Math.floor(Math.random() * 6)
        const pan = side()
        for (let i = 0; i < n; i++) burst({ t: t + i * 0.055, dur: 0.03, vol: 0.06, freq: 1700, q: 3, pan })
      }
      if (due('growl', 16, 30)) growl(t, side())
    } else if (this.theme === 'venice') {
      if (due('bells', 18, 32)) {
        const pan = side()
        for (let k = 0; k < 5; k++) bell(t + k * 1.1, [392, 330, 294][k % 3], 0.04, pan)
      }
      if (due('gull', 6, 14)) gull(t, side())
    } else if (this.theme === 'amazon') {
      if (due('bird', 1, 3.5)) chirp(t, side())
      if (due('macaw', 7, 15)) squawk(t, side())
      if (due('frog', 2, 6)) frog(t, side())
      if (due('howler', 20, 35)) howler(t, side())
    } else if (this.theme === 'christmas' || this.theme === 'iceriver') {
      if (this.theme === 'iceriver' && due('creak', 9, 18)) iceCreak(t, side())
      // music box "Jingle Bells", looping with a pause
      if (!this.musicAt) this.musicAt = t + 1
      while (this.musicAt < t + 0.4) {
        const [f, beats] = JINGLE_BELLS[this.musicIdx]
        musicBoxNote(this.musicAt, f, 0.045)
        this.musicAt += beats * 0.28
        this.musicIdx++
        if (this.musicIdx >= JINGLE_BELLS.length) {
          this.musicIdx = 0
          this.musicAt += 2.5
        }
      }
    } else if (this.theme === 'f1') {
      if (due('crowd', 6, 14)) burst({ t, dur: 1.4, vol: 0.06, freq: 1000, q: 0.6, a: 0.4 }) // a ripple through the stands
    }
  }

  stop() {
    const t = ac.currentTime
    this.out.gain.setTargetAtTime(0, t, 0.2)
    for (const n of this.nodes) n.stop(t + 1)
    setTimeout(() => this.out.disconnect(), 1200)
  }
}

// ---------------------------------------------------------------- race director
let state = null

function resetState() {
  if (state) {
    for (const v of state.voices.values()) v.stop()
    state.ambience?.stop()
  }
  state = { voices: new Map(), ambience: null, theme: null, raceId: null, beeped: new Set(), finished: new Set(), resultsFor: null }
}

/** Called every frame by the race screen. */
export function updateSound(scene, room, myId, now, dt) {
  if (!enabled) return
  const a = audio()
  if (!a || a.state !== 'running') return
  if (!state) resetState()
  const t = a.currentTime

  if (state.theme !== room.theme) {
    state.ambience?.stop()
    state.ambience = new Ambience(room.theme)
    state.theme = room.theme
  }
  state.ambience.update(t)

  if (state.raceId !== room.startAt) {
    state.raceId = room.startAt
    state.beeped.clear()
    state.finished.clear()
    state.resultsFor = null
  }

  // countdown beeps and GO
  const r = room.startAt - now
  for (const mark of [3000, 2000, 1000, 0]) {
    if (r <= mark && r > mark - 600 && !state.beeped.has(mark)) {
      state.beeped.add(mark)
      if (mark) tone({ t, type: 'square', freq: 660, dur: 0.16, vol: 0.06, lp: 2500 })
      else {
        tone({ t, type: 'square', freq: 990, dur: 0.5, vol: 0.07, lp: 3000 })
        if (room.theme === 'f1') cheer(t + 0.1)
      }
    }
  }
  const started = r <= 0

  // engines and sleighs
  const ids = new Set()
  for (const [id, c] of scene.cars) {
    if (!c.def) continue
    ids.add(id)
    const kind = c.def.type
    let v = state.voices.get(id)
    if (v && v.kind !== kind) {
      v.stop()
      v = null
    }
    if (!v) {
      v = kind === 'sleigh' ? new Sleigh() : kind === 'gondola' ? new Rower() : new Engine(kind)
      v.kind = kind
      v.launched = false
      state.voices.set(id, v)
    }
    const mine = id === myId
    const dx = c.x - (scene.camX ?? c.x)
    const vol = mine ? 1 : 0.38 / (1 + (dx / 22) ** 2)
    const pan = Math.max(-0.9, Math.min(0.9, dx / 35))
    if (kind === 'gondola') v.set(c.speed, vol, pan, started, dt)
    else if (kind === 'sleigh') {
      v.set(c.speed, vol, pan, started, dt)
      if (started && !v.launched) {
        v.launched = true
        if (mine) v.ho(vol, pan)
      }
    } else {
      // revving at the line in the last seconds of the countdown
      const rev = !started && r < 3200 && mine ? Math.max(0, Math.sin(now / 170) * 0.35 + Math.sin(now / 410) * 0.15) : 0
      v.set(c.speed, c.accel || 0, vol, pan, rev)
      if (started && !v.launched && r > -800) {
        v.launched = true
        if (ENGINES[kind]?.water) burst({ t, dur: 0.9, vol: 0.14 * vol, type: 'lowpass', freq: 1800, pan, out: carBus, sweep: 500 }) // a surge of spray
        else burst({ t, dur: 0.7, vol: 0.12 * vol, freq: 2600, q: 3, pan, out: carBus, sweep: 1800 }) // tyre chirp
      }
    }
    // crossing the line
    if (c.player?.finishedAt != null && !state.finished.has(id) && c.x > FINISH_X - 5) {
      state.finished.add(id)
      if (mine) {
        if (kind === 'sleigh') v.ho(1, 0)
        if (room.theme === 'f1' || room.theme === 'city') cheer(t, 0.8)
        else if (room.theme === 'christmas' || room.theme === 'iceriver') jingle(t, 1.2, 0)
        else if (room.theme === 'venice') bell(t, 523, 0.06, 0)
        for (const [k, f] of [523.25, 659.25, 783.99, 1046.5].entries()) tone({ t: t + k * 0.09, type: 'triangle', freq: f, dur: 0.5, vol: 0.06 })
      }
    }
  }
  for (const [id, v] of state.voices) {
    if (!ids.has(id)) {
      v.stop()
      state.voices.delete(id)
    }
  }

  // results: a fanfare for the winner
  if (room.status === 'results' && room.results && state.resultsFor !== room.startAt) {
    state.resultsFor = room.startAt
    const myPlace = room.results.find((x) => x.id === myId)?.place
    const notes = myPlace === 1 ? [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5] : [523.25, 659.25, 587.33]
    notes.forEach((f, k) => tone({ t: t + 0.3 + k * 0.14, type: 'triangle', freq: f, dur: k === notes.length - 1 ? 0.8 : 0.25, vol: 0.07 }))
  }
}

/** Silence everything (leaving the race). */
export function stopSound() {
  if (state && ac) resetState()
  state = null
}
