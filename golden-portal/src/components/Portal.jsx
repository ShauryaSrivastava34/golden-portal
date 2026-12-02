import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { scrollBridge, portalState } from '../scrollBridge'

const ORANGE_DEEP = '#FF5A00'
const ORANGE = '#FF8C1A'
const AMBER = '#FFAA3C'
const AMBER_BRIGHT = '#FFC670'
const WARM_WHITE = '#FFEDD0'
const WHITE_HOT = '#FFF7E8'
const BLACK = '#000000'

/* ── Seamless turbulence noise ─────────────────────────── */
function makeTurbulenceTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(size, size)

  function hash(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
    return n - Math.floor(n)
  }
  function smoothNoise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y)
    const fx = x - ix, fy = y - iy
    const ux = fx * fx * (3 - 2 * fx)
    const uy = fy * fy * (3 - 2 * fy)
    const a = hash(ix, iy), b = hash(ix + 1, iy)
    const c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1)
    return (
      a * (1 - ux) * (1 - uy) +
      b * ux * (1 - uy) +
      c * (1 - ux) * uy +
      d * ux * uy
    )
  }
  function fbm(x, y) {
    let v = 0, amp = 0.5, freq = 1
    for (let i = 0; i < 4; i++) {
      v += amp * smoothNoise(x * freq, y * freq)
      freq *= 2
      amp *= 0.5
    }
    return v
  }

  const period = 4
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * period
      const ny = (y / size) * period
      const n1 = fbm(nx, ny)
      const n2 = fbm(nx - period, ny)
      const n3 = fbm(nx, ny - period)
      const n4 = fbm(nx - period, ny - period)
      const fx = x / size, fy = y / size
      const val =
        n1 * (1 - fx) * (1 - fy) +
        n2 * fx * (1 - fy) +
        n3 * (1 - fx) * fy +
        n4 * fx * fy
      const c = Math.floor(val * 255)
      const i = (y * size + x) * 4
      img.data[i] = c
      img.data[i + 1] = c
      img.data[i + 2] = c
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

/* ── Photon ring texture — razor-thin peak ─────────────── */
function makePhotonRingTexture() {
  const s = 512
  const c = document.createElement('canvas')
  c.width = c.height = s
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  g.addColorStop(0.00, 'rgba(255,255,255,0)')
  g.addColorStop(0.75, 'rgba(255,255,255,0)')
  g.addColorStop(0.82, 'rgba(255,255,255,0.06)')
  g.addColorStop(0.87, 'rgba(255,255,255,0.35)')
  g.addColorStop(0.895, 'rgba(255,255,255,1.0)')
  g.addColorStop(0.92, 'rgba(255,255,255,0.28)')
  g.addColorStop(0.96, 'rgba(255,255,255,0.05)')
  g.addColorStop(1.00, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, s, s)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/* ── Small soft glow for dust motes ────────────────────── */
function makeRadialTexture() {
  const s = 128
  const c = document.createElement('canvas')
  c.width = c.height = s
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  g.addColorStop(0.0, 'rgba(255,255,255,1)')
  g.addColorStop(0.3, 'rgba(255,255,255,0.55)')
  g.addColorStop(0.7, 'rgba(255,255,255,0.06)')
  g.addColorStop(1.0, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, s, s)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/* ── Disk shader — uses uDiskPhase so hover/activation spin up ── */
const diskVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const diskFrag = /* glsl */ `
  uniform float uTime;
  uniform float uDiskPhase;
  uniform float uActivated;
  uniform sampler2D uNoise;
  uniform vec3 uColorHot;
  uniform vec3 uColorMid;
  uniform vec3 uColorCool;

  varying vec2 vUv;

  void main() {
    vec2 uv = vUv * 2.0 - 1.0;
    float r = length(uv);
    float a = atan(uv.y, uv.x);

    float innerEdge = 0.50;
    float outerEdge = 0.93;
    float mask = smoothstep(innerEdge - 0.01, innerEdge + 0.015, r) *
                 (1.0 - smoothstep(outerEdge - 0.18, outerEdge, r));
    if (mask < 0.005) discard;

    float omega = 0.55 / pow(r + 0.10, 1.4);
    float rotAngle = a + uDiskPhase * omega;

    vec2 nUV1 = vec2(rotAngle / 6.2831853 * 6.0, r * 3.0 - uTime * 0.10);
    vec2 nUV2 = vec2(rotAngle / 6.2831853 * 13.0, r * 6.5 + uTime * 0.14);
    float turb1 = texture2D(uNoise, nUV1).r;
    float turb2 = texture2D(uNoise, nUV2).r;
    float turb = turb1 * 0.60 + turb2 * 0.40;

    float t = (r - innerEdge) / (outerEdge - innerEdge);
    vec3 color;
    if (t < 0.10) {
      color = mix(vec3(1.0, 0.98, 0.94), uColorHot, t / 0.10);
    } else {
      color = mix(uColorHot, uColorMid, smoothstep(0.10, 0.45, t));
      color = mix(color, uColorCool, smoothstep(0.45, 1.0, t));
    }

    float doppler = 0.5 + 0.5 * cos(a + 1.5707963);
    doppler = pow(doppler, 2.0);

    float innerGlow = 1.0 - smoothstep(innerEdge, innerEdge + 0.06, r);
    innerGlow = pow(innerGlow, 2.2);

    float radialFalloff = 1.0 - smoothstep(0.0, 1.0, t * 1.15);

    float intensity = mask * (0.35 + turb * 0.75) *
                      (0.30 + doppler * 1.05) *
                      radialFalloff *
                      (1.0 + uActivated * 0.3);
    intensity += innerGlow * mask * 0.85;

    vec3 finalColor = mix(color * 0.82, uColorHot, doppler * 0.45);

    gl_FragColor = vec4(finalColor * intensity, intensity * 0.92);
  }
`

/* ── Lensing arc shader ────────────────────────────────── */
const arcVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const arcFrag = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uNoise;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uIsTop;
  uniform float uInnerR;
  uniform float uOuterR;

  varying vec2 vUv;

  void main() {
    vec2 uv = vUv * 2.0 - 1.0;
    float r = length(uv);
    float a = atan(uv.y, uv.x);

    float radialMask = smoothstep(uInnerR - 0.015, uInnerR + 0.02, r) *
                       (1.0 - smoothstep(uOuterR - 0.05, uOuterR, r));
    if (radialMask < 0.005) discard;

    float topness = uv.y / max(r, 0.001);
    float arcMask = smoothstep(-0.55, 0.55, topness * uIsTop);

    float t1 = texture2D(uNoise, vec2(a * 1.4 + uTime * 0.03, r * 3.5 - uTime * 0.06)).r;
    float t2 = texture2D(uNoise, vec2(a * 3.2 - uTime * 0.05, r * 6.0 + uTime * 0.09)).r;
    float turb = 0.55 + t1 * 0.30 + t2 * 0.30;

    float innerBoost = 1.0 - smoothstep(uInnerR, uInnerR + 0.10, r);
    innerBoost = pow(innerBoost, 1.8) * 0.9 + 0.4;

    float intensity = radialMask * arcMask * turb * innerBoost * uOpacity;

    gl_FragColor = vec4(uColor * intensity, intensity);
  }
`

export function Portal({ activated }) {
  const rootRef = useRef()
  const photonRef = useRef()
  const motesRef = useRef()
  const activationRef = useRef(0)
  const hoverRef = useRef(0)
  const revealRef = useRef(0)
  const diskPhaseRef = useRef(0)

  const textures = useMemo(
    () => ({
      noise: makeTurbulenceTexture(),
      photon: makePhotonRingTexture(),
      radial: makeRadialTexture(),
    }),
    []
  )

  const diskUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uDiskPhase: { value: 0 },
      uActivated: { value: 0 },
      uNoise: { value: textures.noise },
      uColorHot: { value: new THREE.Color(WHITE_HOT) },
      uColorMid: { value: new THREE.Color(AMBER_BRIGHT) },
      uColorCool: { value: new THREE.Color(ORANGE_DEEP) },
    }),
    [textures]
  )

  const topArcUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uNoise: { value: textures.noise },
      uColor: { value: new THREE.Color(AMBER_BRIGHT) },
      uOpacity: { value: 0.75 },
      uIsTop: { value: 1 },
      uInnerR: { value: 0.51 },
      uOuterR: { value: 0.70 },
    }),
    [textures]
  )

  const topArcHotUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uNoise: { value: textures.noise },
      uColor: { value: new THREE.Color(WARM_WHITE) },
      uOpacity: { value: 0.55 },
      uIsTop: { value: 1 },
      uInnerR: { value: 0.51 },
      uOuterR: { value: 0.60 },
    }),
    [textures]
  )

  const bottomArcUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uNoise: { value: textures.noise },
      uColor: { value: new THREE.Color(ORANGE) },
      uOpacity: { value: 0.42 },
      uIsTop: { value: -1 },
      uInnerR: { value: 0.51 },
      uOuterR: { value: 0.68 },
    }),
    [textures]
  )

  const revealArcUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uNoise: { value: textures.noise },
      uColor: { value: new THREE.Color(AMBER_BRIGHT) },
      uOpacity: { value: 0 },
      uIsTop: { value: 1 },
      uInnerR: { value: 0.78 },
      uOuterR: { value: 0.92 },
    }),
    [textures]
  )

  const motes = useMemo(
    () =>
      Array.from({ length: 20 }).map(() => ({
        radius: 2.3 + Math.random() * 1.6,
        speed: 0.2 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
        yFlatten: 0.55 + Math.random() * 0.3,
        size: 0.05 + Math.random() * 0.08,
        isWhite: Math.random() > 0.75,
      })),
    []
  )

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime

    /* Activation damping */
    activationRef.current = THREE.MathUtils.damp(
      activationRef.current,
      activated ? 1 : 0,
      2.5,
      delta
    )

    /* Hover damping — brighter when pointer is on the trigger */
    hoverRef.current = THREE.MathUtils.damp(
      hoverRef.current,
      portalState.hovered ? 1 : 0,
      5,
      delta
    )

    /* Permanent reveal damping — set true forever after the secret */
    revealRef.current = THREE.MathUtils.damp(
      revealRef.current,
      portalState.revealed ? 1 : 0,
      2,
      delta
    )

    /* Scroll retreat — portal shrinks and recedes on scroll */
    const scrollProgress = Math.min(1, scrollBridge.progress / 20)
    const scrollScale = 1 - scrollProgress * 0.3

    if (rootRef.current) {
      const target =
        (activated ? 1.10 : 1) * scrollScale * (1 + revealRef.current * 0.04)
      const s = THREE.MathUtils.damp(rootRef.current.scale.x, target, 3.5, delta)
      rootRef.current.scale.setScalar(s)
      rootRef.current.rotation.x = Math.sin(t * 0.15) * 0.018
      rootRef.current.rotation.y = Math.cos(t * 0.12) * 0.022
    }

    /* IDEA 4: disk accelerates on hover (30%) and activation (60%) */
    diskPhaseRef.current +=
      delta * (1 + hoverRef.current * 0.3 + activationRef.current * 0.6)

    /* Sync shader uniforms */
    diskUniforms.uTime.value = t
    diskUniforms.uDiskPhase.value = diskPhaseRef.current
    diskUniforms.uActivated.value = activationRef.current

    topArcUniforms.uTime.value = t
    topArcHotUniforms.uTime.value = t
    bottomArcUniforms.uTime.value = t

    /* IDEA 6: reveal ring fades in when portalState.revealed */
    revealArcUniforms.uTime.value = t
    revealArcUniforms.uOpacity.value = revealRef.current * 0.55

    /* Photon ring — base pulse + hover brightening */
    if (photonRef.current) {
      photonRef.current.material.opacity =
        0.82 + hoverRef.current * 0.14 + Math.sin(t * 2.8) * 0.06
    }

    /* Orbiting motes */
    if (motesRef.current) {
      const speedMult = activated ? 2.0 : 1
      const kids = motesRef.current.children
      for (let i = 0; i < kids.length; i++) {
        const d = motes[i]
        const a = t * d.speed * speedMult + d.phase
        const m = kids[i]
        m.position.x = Math.cos(a) * d.radius
        m.position.y = Math.sin(a) * d.radius * d.yFlatten
        m.position.z = Math.sin(a * 1.2 + d.phase) * 0.4
      }
    }
  })

  const DISK_TILT = -Math.PI * 0.42

  return (
    <group ref={rootRef} scale={0}>
      {/* ═══ ACCRETION DISK ═══ */}
      <group rotation={[DISK_TILT, 0, 0]}>
        <mesh renderOrder={1} raycast={() => null}>
          <planeGeometry args={[8, 8]} />
          <shaderMaterial
            vertexShader={diskVert}
            fragmentShader={diskFrag}
            uniforms={diskUniforms}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* ═══ Orbiting dust motes ═══ */}
      <group ref={motesRef}>
        {motes.map((m, i) => (
          <sprite key={i} scale={[m.size, m.size, 1]}>
            <spriteMaterial
              map={textures.radial}
              color={m.isWhite ? WHITE_HOT : AMBER_BRIGHT}
              transparent
              opacity={0.78}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
        ))}
      </group>

      {/* ═══ EVENT HORIZON — pure black, opaque ═══ */}
      <mesh position={[0, 0, -0.02]} renderOrder={0}>
        <circleGeometry args={[1.95, 128]} />
        <meshBasicMaterial color={BLACK} toneMapped={false} />
      </mesh>

      {/* ═══ PHOTON SPHERE — razor-thin bright ring ═══ */}
      <sprite
        ref={photonRef}
        position={[0, 0, 0.008]}
        scale={[4.4, 4.4, 1]}
        renderOrder={2}
      >
        <spriteMaterial
          map={textures.photon}
          color={WARM_WHITE}
          transparent
          opacity={0.82}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* ═══ GRAVITATIONAL LENSING ARCS ═══ */}

      {/* Broad amber top arc */}
      <mesh position={[0, 0, 0.038]} renderOrder={3} raycast={() => null}>
        <planeGeometry args={[8, 8]} />
        <shaderMaterial
          vertexShader={arcVert}
          fragmentShader={arcFrag}
          uniforms={topArcUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* Tight white-hot inner top arc */}
      <mesh position={[0, 0, 0.042]} renderOrder={3} raycast={() => null}>
        <planeGeometry args={[8, 8]} />
        <shaderMaterial
          vertexShader={arcVert}
          fragmentShader={arcFrag}
          uniforms={topArcHotUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* Dimmer cool bottom arc */}
      <mesh position={[0, 0, 0.032]} renderOrder={3} raycast={() => null}>
        <planeGeometry args={[8, 8]} />
        <shaderMaterial
          vertexShader={arcVert}
          fragmentShader={arcFrag}
          uniforms={bottomArcUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* ═══ IDEA 6: PERMANENT REVEAL RING ═══
         Appears only after the secret has been found. Never
         disappears (portalState.revealed stays true). */}
      <mesh position={[0, 0, 0.036]} renderOrder={3} raycast={() => null}>
        <planeGeometry args={[8, 8]} />
        <shaderMaterial
          vertexShader={arcVert}
          fragmentShader={arcFrag}
          uniforms={revealArcUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}