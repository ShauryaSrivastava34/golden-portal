import { useEffect, useRef } from 'react'
import { scrollBridge } from '../scrollBridge'

export function CursorTrail() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    let width = 0, height = 0, raf = 0
    let prevTime = performance.now()

    const makeSprite = (stops) => {
      const s = document.createElement('canvas')
      s.width = s.height = 64
      const c = s.getContext('2d')
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      stops.forEach(([stop, col]) => g.addColorStop(stop, col))
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
      return s
    }
    const warmSprite = makeSprite([
      [0, 'rgba(255, 237, 208, 1)'],
      [0.25, 'rgba(255, 198, 112, 0.75)'],
      [0.55, 'rgba(255, 140, 26, 0.28)'],
      [1, 'rgba(255, 90, 0, 0)'],
    ])
    const whiteSprite = makeSprite([
      [0, 'rgba(255, 255, 255, 1)'],
      [0.2, 'rgba(255, 237, 208, 0.85)'],
      [0.5, 'rgba(255, 198, 112, 0.35)'],
      [1, 'rgba(255, 140, 26, 0)'],
    ])

    const rawMouse = { x: -1000, y: -1000 }
    const head = { x: -1000, y: -1000 }
    const lastSpawn = { x: -1000, y: -1000 }
    const ribbon = []
    const RIBBON_LENGTH = 32
    const particles = []
    const isMobile = window.innerWidth < 768
    const MAX_PARTICLES = isMobile ? 90 : 180
    const SPAWN_PER_FRAME = isMobile ? 3 : 5

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width * dpr
      canvas.height = height * dpr
      canvas.style.width = width + 'px'
      canvas.style.height = height + 'px'
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const onMove = (e) => { rawMouse.x = e.clientX; rawMouse.y = e.clientY }
    const onTouch = (e) => {
      const t = e.touches[0]
      if (t) { rawMouse.x = t.clientX; rawMouse.y = t.clientY }
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('touchmove', onTouch, { passive: true })

    const tick = (now) => {
      const dt = Math.min(0.05, (now - prevTime) / 1000)
      prevTime = now

      if (rawMouse.x > 0) {
        if (head.x < 0) {
          head.x = rawMouse.x; head.y = rawMouse.y
          lastSpawn.x = rawMouse.x; lastSpawn.y = rawMouse.y
        } else {
          const lerp = 1 - Math.pow(0.0001, dt)
          head.x += (rawMouse.x - head.x) * lerp
          head.y += (rawMouse.y - head.y) * lerp
        }
      }

      ribbon.push({ x: head.x, y: head.y })
      if (ribbon.length > RIBBON_LENGTH) ribbon.shift()

      const dx = head.x - lastSpawn.x
      const dy = head.y - lastSpawn.y
      const dist = Math.hypot(dx, dy)

      /* ── IDEA 5: scroll velocity boosts spawn rate & particle speed ── */
      const vel = scrollBridge.velocity
      const boost = Math.min(3, 1 + vel * 5)

      if (dist > 2 && head.x > 0) {
        const spawnCount = Math.min(SPAWN_PER_FRAME, Math.ceil(dist / 8))
        for (let i = 0; i < spawnCount; i++) {
          if (particles.length >= MAX_PARTICLES) particles.shift()
          const t = i / spawnCount
          const px = lastSpawn.x + dx * t
          const py = lastSpawn.y + dy * t
          const driftUp = Math.random() > 0.72
          const angle = Math.random() * Math.PI * 2
          const speed = (10 + Math.random() * 55) * boost
          particles.push({
            x: px + (Math.random() - 0.5) * 7,
            y: py + (Math.random() - 0.5) * 7,
            vx: Math.cos(angle) * speed * 0.4,
            vy: driftUp ? -(20 + Math.random() * 45) * boost
                        : Math.sin(angle) * speed * 0.4,
            life: 1,
            decay: 0.35 + Math.random() * 0.4,
            size: 4 + Math.random() * 10,
            isWhite: Math.random() > 0.7,
            isEmber: driftUp,
          })
        }
        lastSpawn.x = head.x
        lastSpawn.y = head.y
      }

      /* Scroll burst — spawn a radial spray of sparks */
      if (vel > 0.05 && head.x > 0 && particles.length < MAX_PARTICLES - 10) {
        const burst = Math.min(6, Math.floor(vel * 8))
        for (let i = 0; i < burst; i++) {
          const angle = Math.random() * Math.PI * 2
          const speed = (30 + Math.random() * 80) * boost
          particles.push({
            x: head.x + (Math.random() - 0.5) * 20,
            y: head.y + (Math.random() - 0.5) * 20,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1,
            decay: 0.4 + Math.random() * 0.4,
            size: 3 + Math.random() * 5,
            isWhite: Math.random() > 0.6,
            isEmber: false,
          })
        }
      }

      ctx.clearRect(0, 0, width, height)
      ctx.globalCompositeOperation = 'lighter'

      if (ribbon.length > 2 && ribbon[0].x > 0) {
        for (let i = 1; i < ribbon.length; i++) {
          const p = ribbon[i], prev = ribbon[i - 1]
          const t = i / ribbon.length
          const alpha = t * t * 0.35
          const lineWidth = t * 4 + 0.5
          ctx.strokeStyle = `rgba(255, 198, 112, ${alpha})`
          ctx.lineWidth = lineWidth
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(prev.x, prev.y)
          ctx.lineTo(p.x, p.y)
          ctx.stroke()
        }
      }

      const friction = Math.pow(0.4, dt)
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.vx *= friction
        p.vy *= friction
        p.life -= p.decay * dt
        if (p.life <= 0) { particles.splice(i, 1); continue }

        const alpha = Math.pow(p.life, 1.5)
        const size = p.size * (0.5 + p.life * 0.5)
        const sprite = p.isWhite ? whiteSprite : warmSprite
        ctx.globalAlpha = alpha
        ctx.drawImage(sprite, p.x - size, p.y - size, size * 2, size * 2)

        if (p.isEmber && p.life > 0.4) {
          ctx.globalAlpha = alpha * 0.85
          ctx.fillStyle = '#FFEDD0'
          ctx.beginPath()
          ctx.arc(p.x, p.y, Math.max(0.5, size * 0.15), 0, Math.PI * 2)
          ctx.fill()
        }
      }

      if (head.x > 0) {
        const pulse = 0.85 + Math.sin(now * 0.008) * 0.15
        const headSize = 26 * pulse
        ctx.globalAlpha = 0.55
        ctx.drawImage(warmSprite, head.x - headSize, head.y - headSize,
                      headSize * 2, headSize * 2)
      }

      ctx.globalAlpha = 1
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('touchmove', onTouch)
    }
  }, [])

  return <canvas ref={canvasRef} className="cursor-trail" aria-hidden="true" />
}