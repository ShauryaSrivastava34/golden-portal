import { useRef, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { portalState } from '../scrollBridge'

export function SurpriseTrigger({ onActivate }) {
  const meshRef = useRef()
  const clickedRef = useRef(false)

  /* Clean up cursor + bridge on unmount */
  useEffect(() => {
    return () => {
      document.body.style.cursor = ''
      portalState.hovered = false
    }
  }, [])

  const handleClick = (e) => {
    e.stopPropagation()
    if (clickedRef.current) return
    clickedRef.current = true
    onActivate()
  }

  const handleOver = () => {
    portalState.hovered = true
    document.body.style.cursor = 'pointer'
  }

  const handleOut = () => {
    portalState.hovered = false
    document.body.style.cursor = ''
  }

  useFrame((state) => {
    if (!meshRef.current) return
    const t = state.clock.elapsedTime
    const hoverBoost = portalState.hovered ? 1.08 : 1
    const breath = (1 + Math.sin(t * 1.2) * 0.02) * hoverBoost
    meshRef.current.scale.setScalar(breath)
  })

  return (
    <mesh
      ref={meshRef}
      position={[0, 0, 0.15]}
      onClick={handleClick}
      onPointerOver={handleOver}
      onPointerOut={handleOut}
    >
      <circleGeometry args={[1.7, 64]} />
      <meshBasicMaterial
        color="#FFD700"
        transparent
        opacity={0.001}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  )
}