import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { scrollBridge } from '../scrollBridge'

const ORANGE = '#FF8C1A'
const AMBER_BRIGHT = '#FFC670'
const WARM_WHITE = '#FFEDD0'

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec3  uMouse;
  uniform float uActivation;
  uniform float uPixelRatio;
  uniform float uScrollVel;      /* IDEA 5 */

  attribute float aSize;
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aBrightness;
  attribute float aColorMix;
  attribute float aOrbitFactor;

  varying float vBrightness;
  varying float vColorMix;
  varying float vTwinkle;

  void main() {
    vec3 pos = position;
    float t = uTime;
    float s = aSpeed;

    /* Scroll-velocity "whip" — multiplies organic float amplitude */
    float vib = 1.0 + uScrollVel * 2.0;

    pos.x += sin(t * s * 0.7 + aPhase) * 0.55 * vib;
    pos.y += cos(t * s * 0.5 + aPhase * 1.7) * 0.70 * vib;
    pos.z += sin(t * s * 0.6 + aPhase * 2.3) * 0.35 * vib;

    /* Slow galactic drift */
    float baseAngle = t * 0.035 * aOrbitFactor;
    float cb = cos(baseAngle);
    float sb = sin(baseAngle);
    pos.xy = vec2(pos.x * cb - pos.y * sb, pos.x * sb + pos.y * cb);

    /* Portal orbit */
    float distXY = length(pos.xy);
    float orbitProx = smoothstep(7.5, 1.5, distXY);
    float fastAngle = t * 0.42 * aOrbitFactor;
    float cf = cos(fastAngle);
    float sf = sin(fastAngle);
    vec2 fastOrbit = vec2(pos.x * cf - pos.y * sf, pos.x * sf + pos.y * cf);
    pos.xy = mix(pos.xy, fastOrbit, orbitProx * 0.65);

    /* Mouse attraction */
    vec3 toMouse = uMouse - pos;
    float mouseDist = length(toMouse);
    float pull = smoothstep(6.5, 0.0, mouseDist) * 0.85;
    pos += normalize(toMouse + vec3(0.0001)) * pull;

    /* Activation absorption */
    float dC = length(pos);
    float absorb = uActivation * (0.55 + smoothstep(15.0, 0.5, dC) * 2.6);
    pos += normalize(-pos + vec3(0.0001)) * absorb;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    /* Scroll velocity adds a light flicker */
    vTwinkle = 0.55 + 0.45 * sin(uTime * (1.8 + aPhase * 0.4) + aPhase * 3.0);
    vTwinkle += uScrollVel * 0.25;
    vBrightness = aBrightness;
    vColorMix = aColorMix;

    gl_PointSize = aSize * uPixelRatio * (260.0 / -mvPosition.z);
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 uColorWarm;
  uniform vec3 uColorBright;
  uniform vec3 uColorWhite;
  uniform float uActivation;

  varying float vBrightness;
  varying float vColorMix;
  varying float vTwinkle;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float glow = pow(smoothstep(0.5, 0.0, d), 1.9);

    vec3 warm = mix(uColorWarm, uColorBright, vColorMix);
    vec3 col  = mix(warm, uColorWhite, pow(vColorMix, 2.0));

    float intensity = vBrightness * vTwinkle * (1.0 + uActivation * 0.6);
    float alpha = glow * intensity;

    gl_FragColor = vec4(col * alpha, alpha);
  }
`

export function Particles({ count = 600, activated = false }) {
  const pointsRef = useRef()
  const materialRef = useRef()
  const activationRef = useRef(0)
  const mouseWorldRef = useRef(new THREE.Vector3(0, 0, 0))
  const mouseTargetRef = useRef(new THREE.Vector3(0, 0, 0))

  const actualCount = useMemo(() => {
    if (typeof window === 'undefined') return count
    return window.innerWidth < 768 ? Math.floor(count * 0.55) : count
  }, [count])

  const attributes = useMemo(() => {
    const n = actualCount
    const positions = new Float32Array(n * 3)
    const aSize = new Float32Array(n)
    const aSpeed = new Float32Array(n)
    const aPhase = new Float32Array(n)
    const aBrightness = new Float32Array(n)
    const aColorMix = new Float32Array(n)
    const aOrbitFactor = new Float32Array(n)

    for (let i = 0; i < n; i++) {
      const radius = Math.pow(Math.random(), 0.65) * 18 + 1
      const theta = Math.random() * Math.PI * 2
      const phi = (Math.random() - 0.5) * Math.PI * 0.6

      positions[i * 3] = Math.cos(theta) * Math.cos(phi) * radius
      positions[i * 3 + 1] = Math.sin(theta) * Math.cos(phi) * radius
      positions[i * 3 + 2] = Math.sin(phi) * radius * 0.6 - 3

      aSize[i] = 0.5 + Math.random() * 1.8
      aSpeed[i] = 0.15 + Math.random() * 0.7
      aPhase[i] = Math.random() * Math.PI * 2
      aBrightness[i] = 0.35 + Math.random() * 0.65
      aColorMix[i] = Math.random()
      aOrbitFactor[i] = 0.4 + Math.random() * 1.2
    }
    return {
      positions, aSize, aSpeed, aPhase, aBrightness, aColorMix, aOrbitFactor,
    }
  }, [actualCount])

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector3(0, 0, 0) },
      uActivation: { value: 0 },
      uScrollVel: { value: 0 },                                  // IDEA 5
      uPixelRatio: {
        value:
          typeof window !== 'undefined'
            ? Math.min(window.devicePixelRatio || 1, 2)
            : 1,
      },
      uColorWarm: { value: new THREE.Color(ORANGE).convertSRGBToLinear() },
      uColorBright: { value: new THREE.Color(AMBER_BRIGHT).convertSRGBToLinear() },
      uColorWhite: { value: new THREE.Color(WARM_WHITE).convertSRGBToLinear() },
    }),
    []
  )

  useFrame((state, delta) => {
    if (!materialRef.current) return
    const u = materialRef.current.uniforms
    u.uTime.value = state.clock.elapsedTime

    const { viewport } = state
    const tx = state.mouse.x * (viewport.width / 2) * 0.7
    const ty = state.mouse.y * (viewport.height / 2) * 0.7
    mouseTargetRef.current.set(tx, ty, 0)
    mouseWorldRef.current.lerp(mouseTargetRef.current, 0.08)
    u.uMouse.value.copy(mouseWorldRef.current)

    activationRef.current = THREE.MathUtils.damp(
      activationRef.current, activated ? 1 : 0, 2.5, delta)
    u.uActivation.value = activationRef.current

    /* IDEA 5: scroll-velocity feeds the shader, clamped 0-1 */
    u.uScrollVel.value = Math.min(1, scrollBridge.velocity * 0.3)
  })

  return (
    <points ref={pointsRef} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" array={attributes.positions} count={actualCount} itemSize={3} />
        <bufferAttribute attach="attributes-aSize" array={attributes.aSize} count={actualCount} itemSize={1} />
        <bufferAttribute attach="attributes-aSpeed" array={attributes.aSpeed} count={actualCount} itemSize={1} />
        <bufferAttribute attach="attributes-aPhase" array={attributes.aPhase} count={actualCount} itemSize={1} />
        <bufferAttribute attach="attributes-aBrightness" array={attributes.aBrightness} count={actualCount} itemSize={1} />
        <bufferAttribute attach="attributes-aColorMix" array={attributes.aColorMix} count={actualCount} itemSize={1} />
        <bufferAttribute attach="attributes-aOrbitFactor" array={attributes.aOrbitFactor} count={actualCount} itemSize={1} />
      </bufferGeometry>
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  )
}