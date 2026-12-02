import { useState, useEffect, useCallback, useRef } from 'react'
import { Canvas } from '@react-three/fiber'
import { Scene } from './components/Scene'
import { AudioControl } from './components/AudioControl'
import { CursorTrail } from './components/CursorTrail'
import { getAudioEngine } from './components/AudioEngine'
import { scrollBridge, portalState } from './scrollBridge'
import './styles.css'

/* ─── Eased smooth scroll ─────────────────────────────────── */
function smoothScrollToY(targetY, duration = 1100) {
  const startY = window.scrollY
  const diff = targetY - startY
  if (Math.abs(diff) < 2) return
  let start = null
  function step(ts) {
    if (start === null) start = ts
    const t = Math.min(1, (ts - start) / duration)
    const eased = 1 - Math.pow(1 - t, 3)
    window.scrollTo(0, startY + diff * eased)
    if (t < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

function smoothScrollToElement(el, offset = 0, duration = 1100) {
  if (!el) return
  const y = el.getBoundingClientRect().top + window.scrollY - offset
  smoothScrollToY(y, duration)
}

function useScrollReveal() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) entry.target.classList.add('revealed')
        })
      },
      { threshold: 0.08, rootMargin: '0px 0px -2% 0px' }
    )
    const els = document.querySelectorAll('[data-reveal]')
    els.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])
}

/* ─── Scroll progress + velocity ──────────────────────────── */
function useScrollProgress() {
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    let raf = 0
    let lastY = window.scrollY
    let lastTime = performance.now()

    const onScroll = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        const h = document.documentElement
        const total = h.scrollHeight - h.clientHeight
        const y = h.scrollTop
        const pct = total > 0 ? (y / total) * 100 : 0
        const now = performance.now()
        const dt = Math.max(8, now - lastTime)
        const dy = y - lastY
        const rawVel = Math.abs(dy) / dt

        scrollBridge.velocity = scrollBridge.velocity * 0.6 + rawVel * 0.4
        scrollBridge.progress = pct
        setProgress(pct)
        getAudioEngine().updateScroll(pct)   // IDEA 9

        lastY = y
        lastTime = now
        raf = 0
      })
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])
  return progress
}

/* ─── Velocity decay loop (IDEA 5) ────────────────────────── */
function useVelocityDecay() {
  useEffect(() => {
    let raf
    const decay = () => {
      scrollBridge.velocity *= 0.9
      if (scrollBridge.velocity < 0.005) scrollBridge.velocity = 0
      raf = requestAnimationFrame(decay)
    }
    raf = requestAnimationFrame(decay)
    return () => cancelAnimationFrame(raf)
  }, [])
}

export default function App() {
  const [activated, setActivated] = useState(false)
  const [showSecret, setShowSecret] = useState(false)
  const [zoom, setZoom] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const secretRef = useRef(null)
  const progress = useScrollProgress()

  useScrollReveal()
  useVelocityDecay()

  const handleSurprise = useCallback(() => {
    if (showSecret) return
    setActivated(true)
    setShowSecret(true)
    portalState.revealed = true             // IDEA 6: permanent world change
    getAudioEngine().playPortalReveal()
    setTimeout(() => {
      smoothScrollToElement(secretRef.current, 60, 1400)
    }, 900)
    setTimeout(() => setActivated(false), 5000)
  }, [showSecret])

  const handleEnter = () => {
    setZoom(true)
    getAudioEngine().playWhoosh(0.06)
    setTimeout(() => {
      smoothScrollToElement(document.getElementById('chapter-1'), 0, 1400)
    }, 420)
    setTimeout(() => setZoom(false), 1900)
  }

  const handleBackToHero = () => {           // IDEA 8
    setZoom(true)
    getAudioEngine().playWhoosh(0.05)
    smoothScrollToElement(document.querySelector('.hero'), 0, 1400)
    setTimeout(() => setZoom(false), 1900)
  }

  return (
    <div className="app">
      <div className="canvas-wrapper">
        <Canvas
          camera={{ position: [0, 0, 12], fov: 50 }}
          gl={{ antialias: true, alpha: false }}
          dpr={[1, 2]}
          onCreated={() => setTimeout(() => setLoaded(true), 400)}
        >
          <Scene activated={activated} zoom={zoom} onSurprise={handleSurprise} />
        </Canvas>
      </div>

      <div className="grain" />
      <div className="vignette" />
      <div className="progress-track">
        <div
          className="progress-fill"
          style={{ transform: `scaleY(${progress / 100})` }}
        />
      </div>

      <AudioControl />
      <CursorTrail />

      <div className={`loading-overlay ${loaded ? 'hidden' : ''}`}>
        <span className="loading-text">Preparing the portal</span>
      </div>

      <main className="content">
        <section className="hero">
          <div className="hero-top">
            <span className="hero-mark">✦</span>
            <span>The Golden Portal</span>
            <span className="hero-mark">✦</span>
          </div>

          <div className="hero-center">
            <h1 className="hero-title">
              <span className="hero-line">Beyond</span>
              <span className="hero-line gold">the Ordinary</span>
            </h1>
            <div className="ornament">
              <span className="ornament-line" />
              <span className="ornament-mark">✦</span>
              <span className="ornament-line" />
            </div>
            <p className="hero-subtitle">Some doors are meant to be opened.</p>
            <button className="cta-button" onClick={handleEnter}>
              <span>Enter the Portal</span>
            </button>
          </div>
        </section>

        <section className="story" id="chapter-1">
          <div className="story-inner" data-reveal>
            <span className="section-label">
              {showSecret ? 'I — The Threshold' : 'Chapter I — The Threshold'}
            </span>
            <h2>Not All Doors Were Built</h2>
            <p>
              Some simply <span className="accent">appeared</span> — in the quiet
              hours, in the seams between what is known and what is only
              suspected. This is one of those doors.
            </p>
            <p>
              They say the gold remembers every hand that has touched it. Every
              wish whispered against its rim. Every name spoken under breath,
              hoping the portal might answer.
            </p>
          </div>
        </section>

        <Divider />

        <section className="story" id="chapter-2">
          <div className="story-inner" data-reveal>
            <span className="section-label">
              {showSecret ? 'II — The Whisper' : 'Chapter II — The Whisper'}
            </span>
            <h2>Something Breathes Behind It</h2>
            <p>
              Stand close enough and you will hear it. Not a sound — more like
              the shape a sound leaves behind when it has been spoken and gone.
            </p>
            <p>
              Some hear their own name. Some hear another. Some hear{' '}
              <span className="accent">nothing at all</span> — and those are the
              ones the portal remembers longest.
            </p>
          </div>
        </section>

        <Divider />

        <section className="story" id="chapter-3">
          <div className="story-inner" data-reveal>
            <span className="section-label">
              {showSecret ? 'III — The Choice' : 'Chapter III — The Choice'}
            </span>
            <h2>You Are Already Here</h2>
            <p>
              Every story of the portal begins with someone deciding whether to
              reach for it. Every story ends the same way — with a hand
              reaching.
            </p>
            <p>
              The question was never whether the portal is real. The question is
              whether you are <span className="accent">ready to find out</span>.
            </p>
          </div>
        </section>

        <Divider />

        <section className="secret-section" ref={secretRef}>
          <div className="secret-reveal" data-reveal>
            <div className={`secret-inner ${showSecret ? 'active' : ''}`}>
              {showSecret ? (
                <>
                  <span className="section-label">The Portal Is Open</span>
                  <h2>You Found It</h2>
                  <p>
                    Only those who look closely find what is hidden in plain
                    sight. You touched the heart of the portal — and it
                    answered.
                  </p>
                  <p className="secret-whisper">
                    “The threshold remembers every hand that touches it.”
                  </p>
                </>
              ) : (
                <>
                  <span className="section-label">?</span>
                  <h2>Something Is Hidden</h2>
                  <p>The portal keeps a secret. Look closer.</p>
                </>
              )}
            </div>
          </div>
        </section>

        {/* ═══ IDEA 8 — RESOLUTION SECTION ═══════════════════════ */}
        <section className="resolution">
          <div className="resolution-inner" data-reveal>
            <div className="ornament resolution-ornament">
              <span className="ornament-line" />
              <span className="ornament-mark">✦</span>
              <span className="ornament-line" />
            </div>
            <h2>The Portal Remains Open</h2>
            <p>
              Whether you step through or not, the light is still here — waiting.
              Some doors do not close. They only wait for a hand.
            </p>
            <button className="cta-button" onClick={handleBackToHero}>
              <span>Return to the Threshold</span>
            </button>
          </div>
        </section>

        <footer className="footer">
          <div className="footer-ornament">
            <span className="ornament-line" />
            <span className="ornament-mark">✦</span>
            <span className="ornament-line" />
          </div>
          <p>Crafted in Light and Gold</p>
          <span className="footer-year">Made by Shaurya</span>
        </footer>
      </main>

      <div className={`flash-overlay ${activated ? 'active' : ''}`} />
    </div>
  )
}

function Divider() {
  return (
    <div className="divider">
      <span className="ornament-line" />
      <span className="ornament-mark">✦</span>
      <span className="ornament-line" />
    </div>
  )
}