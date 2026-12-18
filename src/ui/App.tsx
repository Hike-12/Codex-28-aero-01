import { useEffect, useRef, useState } from 'react'
import { createChamberAudio, type ChamberAudio } from '../audio/chamberAudio'
import { DEG, airframe, defaults, tunnelForces, type Setup } from '../physics/aero'
import type { mountChamber, Snapshot } from './chamberScene'
import type { CameraView } from './camera'
import { Icon, Mark } from './Icon'
import { Inspector } from './Inspector'

const phaseLabels = { tunnel: 'Tunnel', release: 'Launching', flight: 'Flight', landed: 'Landed' }
const views = { tail: 'Tail chase', side: 'Side telemetry', orbit: 'Free orbit' } as const
type SceneStatus = 'preparing' | 'ready' | 'unsupported' | 'lost' | 'failed'

function Metric({ label, value, unit, alert = false }: { label: string; value: string; unit?: string; alert?: boolean }) {
  return (
    <div className="metric" data-alert={alert}>
      <dt>{label}</dt>
      <dd>{value}{unit && <span>{unit}</span>}</dd>
    </div>
  )
}

function Telemetry({ snapshot, setup, view }: { snapshot: Snapshot; setup: Setup; view: CameraView }) {
  const { flight, phase } = snapshot
  const forces = flight ?? tunnelForces(airframe(setup))
  const down = flight?.landed
  const risk = Math.min(100, Math.round(100 * forces.risk))
  const ratio = forces.drag > 0 ? forces.lift / forces.drag : 0
  return <section aria-label="Live telemetry" className="telemetry matte">
    <dl>
      <Metric label="L/D ratio" value={down ? '—' : ratio.toFixed(2)} />
      <Metric label="Stall risk" value={down ? '—' : String(risk)} unit={down ? '' : '%'} alert={!down && risk >= 80} />
      <Metric label="Airspeed" value={(down ? 0 : forces.airspeed).toFixed(1)} unit="m/s" />
      <Metric label="Distance" value={(flight?.position.x ?? 0).toFixed(2)} unit="m" />
      {flight && <Metric label="Altitude" value={(down ? 0 : flight.position.y).toFixed(2)} unit="m" />}
      {view === 'side' && flight && phase === 'flight' &&
        <Metric label="Pitch" value={(flight.pitch / DEG).toFixed(1)} unit="°" />}
    </dl>
  </section>
}

export function App() {
  const [setup, setSetup] = useState<Setup>(defaults)
  const [snapshot, setSnapshot] = useState<Snapshot>({ phase: 'tunnel', flight: null, best: null, newBest: false })
  const [vectors, setVectors] = useState(false)
  const [view, setView] = useState<CameraView>('tail')
  const [sound, setSound] = useState(false)
  const [status, setStatus] = useState<SceneStatus>('preparing')
  const [queued, setQueued] = useState(false)
  const [notice, setNotice] = useState('')
  const [full, setFull] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const rail = useRef<HTMLElement>(null)
  const engine = useRef<ReturnType<typeof mountChamber>>(null)
  const controls = useRef({ setup, vectors, view, audio: null as ChamberAudio | null })
  const { phase, flight, best, newBest } = snapshot
  const tunnel = phase === 'tunnel'
  const landed = phase === 'landed'

  function switchView(value: CameraView) {
    controls.current.view = value
    setView(value)
  }
  function reset() {
    setQueued(false)
    switchView('tail')
    engine.current?.reset()
  }
  function launch() {
    if (canvas.current?.dataset.phase) engine.current?.launch()
    else setQueued(true)
  }

  useEffect(() => {
    if (status === 'ready' && queued) {
      setQueued(false)
      engine.current?.launch()
    }
  }, [queued, status])

  useEffect(() => {
    const element = canvas.current!
    let disposed = false
    async function start() {
      // The first view can paint while the WebGL code and instrument fonts arrive.
      const [{ mountChamber }] = await Promise.all([
        import('./chamberScene'),
        document.fonts.load('700 24px "Space Grotesk"').catch(() => []),
        document.fonts.load('500 16px "JetBrains Mono"').catch(() => []),
      ])
      if (disposed) return
      engine.current = mountChamber(element, rail.current!, () => controls.current, (next) => {
        if (next.phase === 'landed') switchView('orbit')
        setSnapshot(next)
      }, () => setStatus('ready'))
      if (!engine.current) setStatus('unsupported')
      else await engine.current.prepared
    }
    void start().catch(() => {
      if (!disposed) setStatus('failed')
    })
    const lose = (event: Event) => {
      event.preventDefault()
      setStatus('lost')
    }
    const restore = () => {
      reset()
      setStatus('ready')
    }
    // A pointer click leaves its button focused. Only a keyboard-focused button owns Space.
    let keyboardFocus = true
    const onPointer = () => { keyboardFocus = false }
    function onKey(event: KeyboardEvent) {
      if (event.code === 'Tab') keyboardFocus = true
      if (event.altKey || event.metaKey || event.ctrlKey || event.repeat) return
      if (event.code === 'KeyR') {
        event.preventDefault()
        reset()
      }
      if (event.code === 'Space' && (!element.dataset.phase || element.dataset.phase === 'tunnel')) {
        if (keyboardFocus && (event.target instanceof HTMLButtonElement || event.target instanceof HTMLSelectElement)) return
        event.preventDefault()
        launch()
      }
    }
    const onFull = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFull)
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer)
    element.addEventListener('webglcontextlost', lose)
    element.addEventListener('webglcontextrestored', restore)
    return () => {
      disposed = true
      engine.current?.dispose()
      engine.current = null
      void controls.current.audio?.dispose()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('fullscreenchange', onFull)
      element.removeEventListener('webglcontextlost', lose)
      element.removeEventListener('webglcontextrestored', restore)
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 3500)
    return () => window.clearTimeout(timeout)
  }, [notice])

  async function toggleAudio() {
    try {
      controls.current.audio ??= createChamberAudio()
      await controls.current.audio.setEnabled(!sound)
      setSound(!sound)
    } catch {
      setNotice('Audio unavailable in this browser')
    }
  }

  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setNotice('Full screen unavailable in this window')
    }
  }

  function change(next: Setup) {
    controls.current.setup = next
    controls.current.audio?.crease()
    setSetup(next)
  }

  function showVectors(value: boolean) {
    controls.current.vectors = value
    setVectors(value)
  }

  return (
    <main className="simulator" data-phase={phase}>
      <canvas className="stage" ref={canvas} aria-label="Three-dimensional wind tunnel and test hall"
        data-interactive={tunnel || (landed && view === 'orbit')} />
      {status !== 'ready' && <img className="first-frame" src="/tunnel.webp" alt="" fetchPriority="high" />}
      <header className="hud-header">
        <div className="identity">
          <h1><Mark />AERO <span>//</span> <span>01</span></h1>
          <span className="mode" role="status"><i />{status === 'preparing' ? 'Preparing' : phaseLabels[phase]}</span>
        </div>
        <div className="best">
          <Icon name="trophy" size={16} /><span>Personal best</span>
          <strong>{best === null ? '—' : best.toFixed(2)} m</strong>
        </div>
      </header>
      <div className="utilities">
        <button className="matte icon-button" aria-label="Sound" aria-pressed={sound} onClick={() => void toggleAudio()}
          title={sound ? 'Mute sound' : 'Enable sound'}>
          <Icon name={sound ? 'sound' : 'mute'} />
        </button>
        {document.fullscreenEnabled && <button className="matte icon-button" aria-label="Full screen" aria-pressed={full}
          title={full ? 'Exit full screen' : 'Full screen'} onClick={() => void toggleFull()}>
          <Icon name={full ? 'shrink' : 'expand'} />
        </button>}
      </div>
      {tunnel && (
        <div className="flow-switch matte segmented" role="group" aria-label="Flow visualization">
          <button aria-pressed={!vectors} onClick={() => showVectors(false)}>
            <Icon name="smoke" size={16} /> Smoke only
          </button>
          <button aria-pressed={vectors} onClick={() => showVectors(true)} aria-label="Flow + L/D Vectors" title="Flow + L/D Vectors">
            <Icon name="vectors" size={16} /> Flow + L/D Vectors
          </button>
        </div>
      )}
      <Inspector rail={rail} setup={setup} change={change} launch={launch} queued={queued}
        ready={status === 'ready' || status === 'preparing'} hidden={!tunnel} />
      {phase !== 'release' && <Telemetry snapshot={snapshot} setup={setup} view={view} />}
      {tunnel && <div className="orbit-hint">
        <Icon name="orbit" size={20} /> Drag to orbit
        <button type="button" aria-label="Reset camera" title="Reset camera" onClick={() => engine.current?.resetCamera()}>
          <Icon name="reset" size={15} />
        </button>
      </div>}
      {(landed || phase === 'flight') && <div className="camera-switch matte segmented" role="group" aria-label="Flight camera">
        {(Object.keys(views) as CameraView[]).filter((key) => landed || key !== 'orbit').map((key) => (
          <button key={key} aria-pressed={view === key} onClick={() => switchView(key)}>
            <Icon name={key} size={18} /> {views[key]}
          </button>
        ))}
      </div>}
      {phase === 'flight' && view === 'side' && flight && flight.risk >= 1 && !flight.landed &&
        <div className="stall" role="status">Stall</div>}
      {landed && flight && <section className="result matte" role="status">
        <div>
          <span>{newBest ? 'New personal best' : 'Landing distance'}</span>
          <strong>{flight.position.x.toFixed(2)}<small> m</small></strong>
        </div>
        <span className="airtime">{flight.time.toFixed(2)} s</span>
      </section>}
      {!tunnel && <button className="return matte" onClick={reset} aria-keyshortcuts="R">
        <Icon name="replay" /> Back to tunnel <kbd>R</kbd>
      </button>}
      {status === 'unsupported' && <div className="notice matte" role="alert">WebGL 2 is required. Enable hardware acceleration to open the tunnel.</div>}
      {status === 'lost' && <div className="notice matte" role="status">Restoring the 3D view…</div>}
      {status === 'failed' && <div className="notice matte" role="alert">Could not open the tunnel. Reload to retry.</div>}
      {notice && <div className="notice matte" role="status">{notice}</div>}
    </main>
  )
}
