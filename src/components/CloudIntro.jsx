import { useEffect } from 'react'
import './CloudIntro.css'

const REVEAL_MS = 2400
const INTRO_WAIT_MS = 1800

export default function CloudIntro({ phase, setPhase, calm }) {
  useEffect(() => {
    if (phase === 'loading') {
      // Deja la niebla detrás del contenido mientras el árbol sigue cargando.
      const timeout = setTimeout(() => {
        setPhase((current) => current === 'loading' ? 'error' : current)
      }, INTRO_WAIT_MS)
      return () => clearTimeout(timeout)
    }

    if (phase === 'ready') {
      const frame = requestAnimationFrame(() => {
        setPhase((current) => current === 'ready' ? 'revealing' : current)
      })
      return () => cancelAnimationFrame(frame)
    }

    if (phase === 'revealing' || phase === 'revealing-late') {
      const timeout = setTimeout(() => {
        setPhase((current) => current === phase ? 'complete' : current)
      }, calm ? 180 : REVEAL_MS + 100)
      return () => clearTimeout(timeout)
    }
  }, [phase, calm, setPhase])

  if (phase === 'complete') return null

  return (
    <div
      className="cloud-intro"
      data-phase={phase}
      data-calm={calm ? '' : undefined}
      style={{ '--cloud-reveal-duration': `${REVEAL_MS}ms` }}
    >
      <div className="cloud-intro__mist cloud-intro__mist--rear" aria-hidden="true" />
      <div className="cloud-intro__mist cloud-intro__mist--middle" aria-hidden="true" />
      <div className="cloud-intro__mist cloud-intro__mist--front" aria-hidden="true" />
      {phase !== 'error' && phase !== 'revealing-late' && (
        <p className="cloud-intro__status" role="status">La mente no tiene límites. El tiempo sí.</p>
      )}
    </div>
  )
}
