import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import * as THREE from 'three'

export function SceneEnvironment() {
  const { gl, scene } = useThree()

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const envScene = new THREE.Scene()
    envScene.background = new THREE.Color(0x050505)

    const created = []

    const addEmitter = (color, intensity, position, size) => {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
      })
      const geo = new THREE.SphereGeometry(size, 16, 16)
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.set(position[0], position[1], position[2])
      envScene.add(mesh)
      created.push({ geo, mat })
    }

    // Warm gold key reflections
    addEmitter('#FFD700', 3, [8, 6, 4], 2.5)
    addEmitter('#D4AF37', 2, [-8, 5, -2], 2.0)
    // White fill reflections
    addEmitter('#ffffff', 2, [-6, -2, 3], 2.0)
    addEmitter('#ffffff', 1, [2, 8, 2], 1.5)
    // Warm bounce from below
    addEmitter('#D4AF37', 1.5, [0, -8, 2], 1.8)

    const envMap = pmrem.fromScene(envScene, 0.04).texture
    scene.environment = envMap

    return () => {
      scene.environment = null
      envMap.dispose()
      created.forEach(({ geo, mat }) => {
        geo.dispose()
        mat.dispose()
      })
      pmrem.dispose()
    }
  }, [gl, scene])

  return null
}