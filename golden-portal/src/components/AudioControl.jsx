import { useState, useEffect } from 'react'
import { getAudioEngine } from './AudioEngine'

export function AudioControl() {
  const [enabled, setEnabled] = useState(false)
  const [started, setStarted] = useState(false)

  // Expose a global so other components can flip audio on
  useEffect(() => {
    window.__portalAudioSetEnabled = (v) => setEnabled(v)
    return () => {
      delete window.__portalAudioSetEnabled
    }
  }, [])

  const toggle = async () => {
    const engine = getAudioEngine()
    if (!enabled) {
      await engine.start()
      engine.setMuted(false)
      setEnabled(true)
      setStarted(true)
    } else {
      engine.setMuted(true)
      setEnabled(false)
    }
  }

  return (
    <button
      className={`audio-toggle ${enabled ? 'active' : ''} ${
        started ? 'started' : 'invite'
      }`}
      onClick={toggle}
      aria-label={enabled ? 'Mute ambient audio' : 'Enable ambient audio'}
      title={enabled ? 'Mute sound' : 'Enable sound'}
      type="button"
    >
      <span className="audio-bars" aria-hidden="true">
        <span className="bar" />
        <span className="bar" />
        <span className="bar" />
        <span className="bar" />
      </span>
      <span className="audio-label">
        {enabled ? 'SOUND ON' : started ? 'MUTED' : 'SOUND'}
      </span>
    </button>
  )
}