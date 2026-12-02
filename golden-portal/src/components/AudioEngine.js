import { scrollBridge } from '../scrollBridge'

/* ─────────────────────────────────────────────────────────────
   AudioEngine — procedurally synthesised cinematic drone
   No external audio files. Uses Web Audio API only.
   Idea 9: filter cutoff + Q react to scroll depth.
   ───────────────────────────────────────────────────────────── */

class AudioEngine {
  constructor() {
    this.ctx = null
    this.masterGain = null
    this.padGain = null
    this.reverbIn = null
    this.padFilter = null
    this.droneOscillators = []
    this.isPlaying = false
    this.isMuted = false
  }

  async ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume()
        } catch (e) {
          /* ignore */
        }
      }
      return
    }

    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    this.ctx = new Ctx()

    // ── Master gain (silent until start) ──────────────────────
    this.masterGain = this.ctx.createGain()
    this.masterGain.gain.value = 0
    this.masterGain.connect(this.ctx.destination)

    // ── Fake reverb: feedback delay ────────────────────────────
    const delay = this.ctx.createDelay(2.0)
    delay.delayTime.value = 0.42

    const feedback = this.ctx.createGain()
    feedback.gain.value = 0.38

    const dampFilter = this.ctx.createBiquadFilter()
    dampFilter.type = 'lowpass'
    dampFilter.frequency.value = 900

    delay.connect(dampFilter)
    dampFilter.connect(feedback)
    feedback.connect(delay)
    delay.connect(this.masterGain)
    this.reverbIn = delay

    // ── Pad bus ────────────────────────────────────────────────
    this.padGain = this.ctx.createGain()
    this.padGain.gain.value = 0.55
    this.padGain.connect(this.masterGain)
    this.padGain.connect(delay)
  }

  async start() {
    await this.ensureContext()
    if (!this.ctx) return
    if (this.isPlaying) {
      this.setMuted(false)
      return
    }
    this.isPlaying = true
    this.isMuted = false

    const now = this.ctx.currentTime

    // Fade master gain in gently (3s) — avoids a jarring start
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now)
    this.masterGain.gain.linearRampToValueAtTime(0.42, now + 3.0)

    // ── Pad filter (warm, breathing, scroll-reactive) ──────────
    const padFilter = this.ctx.createBiquadFilter()
    padFilter.type = 'lowpass'
    padFilter.frequency.value = 1100
    padFilter.Q.value = 0.6
    padFilter.connect(this.padGain)
    this.padFilter = padFilter

    // Slow LFO modulates cutoff — the pad "breathes"
    const lfo = this.ctx.createOscillator()
    lfo.frequency.value = 0.055
    const lfoGain = this.ctx.createGain()
    lfoGain.gain.value = 380
    lfo.connect(lfoGain)
    lfoGain.connect(padFilter.frequency)
    lfo.start(now)
    this.droneOscillators.push(lfo)

    // Harmonic drone layers — A minor, wide and rich
    const notes = [
      { freq: 55.0, gain: 0.09, detune: 0 },
      { freq: 82.41, gain: 0.06, detune: 3 },
      { freq: 110.0, gain: 0.05, detune: -4 },
      { freq: 130.8, gain: 0.025, detune: 5 },
      { freq: 164.8, gain: 0.035, detune: -3 },
      { freq: 220.0, gain: 0.02, detune: 4 },
      { freq: 329.6, gain: 0.012, detune: -2 },
    ]

    notes.forEach(({ freq, gain, detune }) => {
      for (const dir of [-1, 1]) {
        const osc = this.ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.value = freq
        osc.detune.value = detune + dir * 4

        const g = this.ctx.createGain()
        g.gain.value = gain * 0.5

        osc.connect(g)
        g.connect(padFilter)
        osc.start(now)
        this.droneOscillators.push(osc)
      }
    })

    // ── High shimmer layer — quiet glassy top end ──────────────
    const shimmerFilter = this.ctx.createBiquadFilter()
    shimmerFilter.type = 'bandpass'
    shimmerFilter.frequency.value = 3200
    shimmerFilter.Q.value = 1.8

    const shimmerGain = this.ctx.createGain()
    shimmerGain.gain.value = 0.009

    shimmerFilter.connect(shimmerGain)
    shimmerGain.connect(this.masterGain)
    shimmerGain.connect(this.reverbIn)

    for (const f of [1760, 2349, 2637, 3520]) {
      const osc = this.ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = f
      osc.detune.value = Math.random() * 10 - 5

      const g = this.ctx.createGain()
      g.gain.value = 0.005

      osc.connect(g)
      g.connect(shimmerFilter)
      osc.start(now)
      this.droneOscillators.push(osc)
    }

    // Sync filter to wherever the user currently is on the page
    this.updateScroll(scrollBridge.progress)
  }

  stop() {
    if (!this.ctx || !this.isPlaying) return
    this.isPlaying = false
    this.isMuted = true

    const now = this.ctx.currentTime
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now)
    this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 1.2)

    const dyingOscs = this.droneOscillators
    this.droneOscillators = []
    this.padFilter = null

    setTimeout(() => {
      dyingOscs.forEach((osc) => {
        try {
          osc.stop()
        } catch (e) {
          /* already stopped */
        }
        try {
          osc.disconnect()
        } catch (e) {
          /* ignore */
        }
      })
    }, 1300)
  }

  setMuted(muted) {
    if (!this.ctx || !this.masterGain) return
    this.isMuted = muted
    const now = this.ctx.currentTime
    const target = muted ? 0.0001 : 0.42

    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now)
    this.masterGain.gain.linearRampToValueAtTime(target, now + 0.45)
  }

  /* ── IDEA 9: react to scroll depth ────────────────────────── */
  updateScroll(progress) {
    if (!this.ctx || !this.isPlaying || !this.padFilter) return
    const now = this.ctx.currentTime
    const p = Math.max(0, Math.min(1, progress / 100))

    /* Filter opens up as you descend — 1100 Hz → 1800 Hz */
    this.padFilter.frequency.setTargetAtTime(1100 + p * 700, now, 0.5)

    /* Resonance grows subtly — adds presence without honking */
    this.padFilter.Q.setTargetAtTime(0.6 + p * 0.8, now, 0.5)
  }

  /* ── One-shot: golden bell chime ───────────────────────────── */
  playChime() {
    if (!this.ctx || !this.isPlaying) return
    const now = this.ctx.currentTime

    const partials = [
      { freq: 880, gain: 0.14, decay: 2.6 },
      { freq: 1320, gain: 0.07, decay: 2.2 },
      { freq: 1760, gain: 0.035, decay: 1.8 },
    ]

    partials.forEach(({ freq, gain, decay }) => {
      const osc = this.ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = freq

      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.0001, now)
      g.gain.linearRampToValueAtTime(gain, now + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, now + decay)

      osc.connect(g)
      g.connect(this.masterGain)
      if (this.reverbIn) g.connect(this.reverbIn)

      osc.start(now)
      osc.stop(now + decay + 0.1)
    })
  }

  /* ── One-shot: whoosh sweep ───────────────────────────────── */
  playWhoosh(volume = 0.12) {
    if (!this.ctx || !this.isPlaying) return
    const now = this.ctx.currentTime

    const duration = 1.5
    const bufferSize = Math.floor(this.ctx.sampleRate * duration)
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1
    }

    const noise = this.ctx.createBufferSource()
    noise.buffer = buffer

    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 2.2
    filter.frequency.setValueAtTime(180, now)
    filter.frequency.exponentialRampToValueAtTime(4200, now + 0.75)
    filter.frequency.exponentialRampToValueAtTime(280, now + 1.4)

    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(volume, now + 0.15)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45)

    noise.connect(filter)
    filter.connect(gain)
    gain.connect(this.masterGain)
    if (this.reverbIn) gain.connect(this.reverbIn)

    noise.start(now)
    noise.stop(now + duration)
  }

  /* ── Combined cinematic burst for the surprise ────────────── */
  playPortalReveal() {
    this.playWhoosh(0.16)
    setTimeout(() => this.playChime(), 320)
  }
}

/* ── Singleton ──────────────────────────────────────────────── */
let engine = null
export function getAudioEngine() {
  if (!engine) engine = new AudioEngine()
  return engine
}