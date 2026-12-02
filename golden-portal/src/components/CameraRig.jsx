import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { scrollBridge } from '../scrollBridge'

export function CameraRig({ zoom }) {
  const target = useRef(new THREE.Vector3(0, 0, 12))
  const smooth = useRef({ x: 0, y: 0 })

  useFrame((state, delta) => {
    const { camera, mouse } = state
    const t = state.clock.elapsedTime

    /* Ease raw mouse */
    smooth.current.x = THREE.MathUtils.damp(smooth.current.x, mouse.x, 4, delta)
    smooth.current.y = THREE.MathUtils.damp(smooth.current.y, mouse.y, 4, delta)

    /* Idle breathing */
    const idleX = Math.sin(t * 0.14) * 0.45
    const idleY = Math.cos(t * 0.11) * 0.28

    /* Scroll-driven retreat: hero (12) → chapter 1+ (16)
       Scroll progress is 0-100, mapped to 0-1 over the first 20%
       (which is exactly when chapter 1 fills the viewport).           */
    const scrollProgress = Math.min(1, scrollBridge.progress / 20)
    const scrollZ = 12 + scrollProgress * 4

    /* Zoom punch-in wins while active, but yields to scroll once
       the retreat would take the camera further than the zoom.        */
    const baseZ = zoom ? Math.min(8.5, scrollZ) : scrollZ

    target.current.set(
      smooth.current.x * 1.2 + idleX,
      smooth.current.y * 0.7 + idleY,
      baseZ
    )

    camera.position.lerp(target.current, 0.03)
    camera.lookAt(0, 0, 0)
  })

  return null
}