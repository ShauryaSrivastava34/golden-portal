import * as THREE from 'three'
import { Portal } from './Portal'
import { Particles } from './Particles'
import { CameraRig } from './CameraRig'
import { SurpriseTrigger } from './SurpriseTrigger'
import { SceneEnvironment } from './SceneEnvironment'

export function Scene({ activated, zoom, onSurprise }) {
  return (
    <>
      <color attach="background" args={['#000000']} />
      {/* Atmospheric depth — particles and portal recede into darkness */}
      <fog attach="fog" args={['#000000', 10, 26]} />

      <SceneEnvironment />

      {/* Dramatic three-colour lighting */}
      <ambientLight intensity={0.08} color="#ffffff" />
      <directionalLight position={[5, 5, 5]} intensity={2.3} color="#FFD700" />
      <directionalLight position={[-5, -3, 4]} intensity={1.0} color="#ffffff" />
      <pointLight position={[0, 0, 6]} intensity={2.6} color="#FFD700" distance={15} />
      <spotLight
        position={[0, 8, 3]}
        angle={0.5}
        penumbra={1}
        intensity={3.2}
        color="#FFD700"
      />

      {/* Distant dark backdrop — no visible horizon, pure void */}
      <mesh position={[0, 0, -18]}>
        <planeGeometry args={[80, 60]} />
        <meshBasicMaterial color="#000000" />
      </mesh>

      <CameraRig zoom={zoom} />
      <Portal activated={activated} />
      <Particles count={600} activated={activated} />
      <SurpriseTrigger onActivate={onSurprise} />
    </>
  )
}