import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createChamberAudio, type ChamberAudio } from '../audio/chamberAudio'
import { defaults, type Setup } from '../physics/aero'
import type { mountChamber, Snapshot } from './chamberScene'
import type { CameraView } from './camera'
import { Icon, Mark } from './Icon'
import { Inspector, selectedPreset } from './Inspector'
import { Telemetry } from './Telemetry'

const phaseLabels = { tunnel: 'Tunnel', release: 'Launching', flight: 'Flight', landed: 'Landed' }
const views = [
  { id: 'tail', label: 'Tail chase', short: 'Tail' },
  { id: 'side', label: 'Side telemetry', short: 'Side' },
  { id: 'orbit', label: 'Free orbit', short: 'Orbit' },
] as const
type SceneStatus = 'preparing' | 'ready' | 'unsupported' | 'lost' | 'failed'

type ViewProps = {
  tunnel: boolean
  landed: boolean
  vectors: boolean
  view: CameraView
  showVectors: (value: boolean) => void
  switchView: (value: CameraView) => void
}

function ViewControls({ tunnel, landed, vectors, view, showVectors, switchView }: ViewProps) {
  const position = tunnel ? Number(vectors) : views.findIndex(camera => camera.id === view)
  const indicator = { '--index': position, '--count': tunnel ? 2 : views.length } as CSSProperties
  if (tunnel) {
    return <div className="flow-switch segmented" role="group" aria-label="Flow visualization" style={indicator}>
      <button aria-pressed={!vectors} onClick={() => showVectors(false)} aria-label="Smoke only">
        <Icon name="smoke" /><span>Smoke<span className="long-label"> only</span></span>
      </button>
      <button aria-pressed={vectors} onClick={() => showVectors(true)} aria-label="Flow + L/D Vectors" title="Flow + L/D Vectors">
        <Icon name="vectors" /><span><span className="long-label">Flow + L/D </span>Vectors</span>
      </button>
    </div>
  }
  return <div className="camera-switch segmented" role="group" aria-label="Flight camera" style={indicator}>
    {views.map(({ id, label, short }) => (
      <button key={id} aria-label={label} aria-pressed={view === id} onClick={() => switchView(id)}
        disabled={id === 'orbit' && !landed} title={id === 'orbit' && !landed ? 'Available after landing' : label}>
        <Icon name={id} /><span className="long-label">{label}</span>
        <span className="short-label">{short}</span>
      </button>
    ))}
  </div>
}

export function App() {
  const [setup, setSetup] = useState<Setup>(defaults)
  const [snapshot, setSnapshot] = useState<Snapshot>({ phase: 'tunnel', flight: null, best: null, newBest: false, profile: null })
  const [vectors, setVectors] = useState(false)
  const [view, setView] = useState<CameraView>('tail')
  const [sound, setSound] = useState(false)
  const [status, setStatus] = useState<SceneStatus>('preparing')
  const [queued, setQueued] = useState(false)
  const [notice, setNotice] = useState('')
  const [full, setFull] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const engine = useRef<ReturnType<typeof mountChamber>>(null)
  const controls = useRef({ setup, vectors, view, audio: null as ChamberAudio | null })
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const { phase, best } = snapshot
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
      engine.current = mountChamber(element, frame.current!, () => controls.current, (next) => {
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
        if (keyboardFocus && event.target instanceof HTMLButtonElement) return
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
    <main className="simulator" data-phase={phase} data-collapsed={collapsed} data-drawer={drawer}>
      <header className="bar">
        <div className="hud-header">
          <h1><Mark />AERO <span>//</span> <span>01</span></h1>
          <span className="mode" role="status"><i />{status === 'preparing' ? 'Preparing' : phaseLabels[phase]}</span>
          <div className="best">
            <span><span className="long-label">Personal </span>best</span>
            <strong>{best === null ? '—' : best.toFixed(2) + ' m'}</strong>
          </div>
        </div>
        <ViewControls {...{ tunnel, landed, vectors, view, showVectors, switchView }} />
        <div className="utilities">
          <button className="icon-button" aria-label="Sound" aria-pressed={sound} onClick={() => void toggleAudio()}
            title={sound ? 'Mute sound' : 'Enable sound'}>
            <Icon name={sound ? 'sound' : 'mute'} size={20} />
          </button>
          {document.fullscreenEnabled && <button className="icon-button" aria-label="Full screen" aria-pressed={full}
            title={full ? 'Exit full screen' : 'Full screen'} onClick={() => void toggleFull()}>
            <Icon name={full ? 'shrink' : 'expand'} size={20} />
          </button>}
        </div>
      </header>

      <div className="viewport">
        <canvas className="stage" ref={canvas} aria-label="Three-dimensional wind tunnel and test hall"
          data-interactive={tunnel || (landed && view === 'orbit')} />
        <div className="framing" ref={frame}>
          {status !== 'ready' && <img className="first-frame" src="/tunnel.webp" alt="" fetchPriority="high" />}
        </div>
        <Inspector setup={setup} change={change} hidden={!tunnel} collapsed={collapsed}
          toggle={() => setCollapsed(!collapsed)} />
        {status === 'unsupported' && <div className="notice" role="alert">WebGL 2 is required. Enable hardware acceleration to open the tunnel.</div>}
        {status === 'lost' && <div className="notice" role="status">Restoring the 3D view…</div>}
        {status === 'failed' && <div className="notice" role="alert">Could not open the tunnel. Reload to retry.</div>}
        {notice && <div className="notice" role="status">{notice}</div>}
      </div>

      <footer className="dock">
        <Telemetry snapshot={snapshot} setup={setup} view={view} />
        {tunnel && <div className="orbit-hint">
          <Icon name="orbit" size={20} /><span>Drag to orbit</span>
          <button className="icon-button" aria-label="Reset camera" title="Reset camera" onClick={() => engine.current?.resetCamera()}>
            <Icon name="reset" size={16} />
          </button>
        </div>}
        {tunnel ? <>
          <button type="button" className="drawer-toggle" aria-expanded={drawer} aria-controls="airframe"
            onClick={() => setDrawer(!drawer)}>
            <Icon name="controls" /><span>{drawer ? 'Airframe' : selectedPreset(setup) ?? 'Custom fold'}</span>
            <Icon name="down" size={16} />
          </button>
          <button className="launch-button action" disabled={queued || (status !== 'ready' && status !== 'preparing')}
            onClick={launch} aria-keyshortcuts="Space">
            <Icon name="launch" size={21} /><span>{queued ? 'Queued' : 'Launch'}</span><kbd>Space</kbd>
          </button>
        </> : <button className="return action" onClick={reset} aria-keyshortcuts="R">
          <Icon name="replay" size={20} /> Back to tunnel <kbd>R</kbd>
        </button>}
      </footer>
    </main>
  )
}
