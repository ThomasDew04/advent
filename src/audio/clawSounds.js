// Geluidjes van de grijpmachine (bal 21) en het bijlwerpen (bal 23), live gemaakt met de Web Audio API.
// Ze volgen de geluidsknop van de site: staat die uit, dan zwijgt de machine ook.

import { getContext } from './music.js'

const VOLUME = 0.22
let motor = null

const ready = () => {
  const ctx = getContext()
  return ctx?.state === 'running' && localStorage.getItem('advent-muted') !== '1' ? ctx : null
}

function tone(ctx, { from, to = from, at = 0, length = 0.15, vol = 1, type = 'square' }) {
  const t = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + length)
  env.gain.setValueAtTime(0.0001, t)
  env.gain.linearRampToValueAtTime(vol * VOLUME, t + 0.01)
  env.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(env).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + length + 0.02)
}

function noise(ctx, { at = 0, length = 0.2, vol = 1, freq = 1200, type = 'lowpass' }) {
  const t = ctx.currentTime + at
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()
  src.buffer = buffer
  filter.type = type
  filter.frequency.value = freq
  env.gain.setValueAtTime(vol * VOLUME, t)
  env.gain.exponentialRampToValueAtTime(0.0001, t + length)
  src.connect(filter).connect(env).connect(ctx.destination)
  src.start(t)
}

const tune = (ctx, notes, step, opts) =>
  notes.forEach((f, i) => f && tone(ctx, { from: f, at: i * step, length: step * 1.6, vol: 0.5, ...opts }))

const SOUNDS = {
  kiss: (c) => {
    tone(c, { from: 500, to: 1500, length: 0.09, type: 'sine' })
    noise(c, { at: 0.07, length: 0.05, freq: 3000, vol: 0.6 })
  },
  coin: (c) => tune(c, [988, 1319], 0.09, { length: 0.4 }),
  powerUp: (c) => {
    tone(c, { from: 80, to: 900, length: 0.8, type: 'sawtooth', vol: 0.35 })
    tune(c, [0, 0, 0, 0, 0, 0, 523, 659, 784, 1047], 0.1)
  },
  grab: (c) => tune(c, [660, 880], 0.07),
  down: (c) => tone(c, { from: 420, to: 160, length: 1.2, type: 'triangle', vol: 0.5 }),
  up: (c) => tone(c, { from: 160, to: 420, length: 1.2, type: 'triangle', vol: 0.5 }),
  clamp: (c) => {
    noise(c, { length: 0.06, freq: 2500 })
    tone(c, { from: 240, to: 120, length: 0.09 })
  },
  drumroll: (c) => {
    for (let i = 0; i < 26; i++) noise(c, { at: i * 0.055, length: 0.05, freq: 500, vol: 0.3 + i * 0.03 })
  },
  slip: (c) => tone(c, { from: 1300, to: 260, length: 0.45, type: 'sine' }),
  wobble: (c) => [0, 1, 2, 3, 4].forEach((i) => tone(c, { from: 300 + i * 40, to: 420 + i * 40, at: i * 0.38, length: 0.3, type: 'sine', vol: 0.6 })),
  boing: (c) => tone(c, { from: 130, to: 620, length: 0.35, type: 'triangle' }),
  thud: (c) => {
    noise(c, { length: 0.25, freq: 220, vol: 2 })
    tone(c, { from: 110, to: 45, length: 0.25, type: 'sine', vol: 1.6 })
  },
  sad: (c) => tune(c, [392, 370, 349, 330], 0.26, { type: 'sawtooth', vol: 0.35 }),
  creak: (c) => tone(c, { from: 190, to: 320, length: 0.3, type: 'sawtooth', vol: 0.4 }),
  snap: (c) => {
    noise(c, { length: 0.12, freq: 4000, type: 'highpass', vol: 1.6 })
    tone(c, { from: 1800, to: 90, length: 0.4, type: 'sawtooth', vol: 0.5 })
  },
  powerDown: (c) => tone(c, { from: 600, to: 40, length: 1.4, type: 'sawtooth', vol: 0.5 }),
  alarm: (c) => [0, 1, 2].forEach((i) => tone(c, { from: 620, to: 880, at: i * 0.6, length: 0.5, vol: 0.3 })),
  hammer: (c) => {
    tone(c, { from: 1500, to: 900, length: 0.12, type: 'triangle' })
    noise(c, { length: 0.05, freq: 5000, type: 'highpass' })
  },
  squeak: (c) => tone(c, { from: 700, to: 1200, length: 0.12, type: 'sine' }),
  win: (c) => {
    tune(c, [523, 523, 523, 698, 0, 523, 698, 880, 1047, 0, 1047], 0.13)
    tune(c, [262, 262, 262, 349, 0, 262, 349, 440, 523, 0, 523], 0.13, { type: 'triangle', vol: 0.8 })
  },
  open: (c) => tune(c, [523, 659, 784, 1047, 1319, 1568], 0.07, { type: 'triangle', vol: 0.9 }),
  // Bijlwerpen (bal 23)
  whoosh: (c) => {
    noise(c, { length: 0.32, freq: 700, type: 'bandpass', vol: 1.4 })
    noise(c, { at: 0.16, length: 0.3, freq: 1100, type: 'bandpass', vol: 1.1 })
  },
  chop: (c) => {
    noise(c, { length: 0.05, freq: 3500, type: 'highpass', vol: 1.4 })
    noise(c, { length: 0.22, freq: 380, vol: 2.4 })
    tone(c, { from: 170, to: 60, length: 0.2, type: 'sine', vol: 1.8 })
  },
  clank: (c) => {
    tone(c, { from: 1900, to: 1750, length: 0.5, type: 'triangle', vol: 0.7 })
    tone(c, { from: 2730, to: 2650, length: 0.35, type: 'sine', vol: 0.5 })
    noise(c, { length: 0.06, freq: 4000, type: 'highpass' })
  },
  bullseye: (c) => tune(c, [1047, 1319, 1568, 2093], 0.06, { type: 'triangle', vol: 0.8 }),
  pop: (c) => {
    tone(c, { from: 380, to: 1400, length: 0.12, type: 'sine', vol: 1.2 })
    tune(c, [0, 1319, 1760], 0.07, { type: 'triangle', vol: 0.6 })
  },
}

export function playSound(name) {
  const ctx = ready()
  if (ctx) SOUNDS[name](ctx)
}

// Gezoem zolang de grijper rijdt
export function setMotor(on) {
  if (on === Boolean(motor)) return
  if (!on) {
    const { osc, env, ctx } = motor
    motor = null
    env.gain.setTargetAtTime(0, ctx.currentTime, 0.04)
    osc.stop(ctx.currentTime + 0.25)
    return
  }
  const ctx = ready()
  if (!ctx) return
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  osc.type = 'sawtooth'
  osc.frequency.value = 92
  filter.frequency.value = 480
  env.gain.value = 0
  env.gain.setTargetAtTime(VOLUME * 0.4, ctx.currentTime, 0.05)
  osc.connect(filter).connect(env).connect(ctx.destination)
  osc.start()
  motor = { osc, env, ctx }
}
