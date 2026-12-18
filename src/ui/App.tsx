import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createChamberAudio } from '../audio/chamberAudio'
import { defaults, wingLoading, type Flight, type Setup } from '../physics/aero'
import { Icon } from './Icon'
import { mountChamber, type Phase, type View } from './chamberScene'

const controls = [
  { key: 'speed', label: 'Launch speed', min: 4, max: 12, step: 0.1, unit: 'm/s' },
  { key: 'trim', label: 'Nose weight', min: 0, max: 4, step: 0.1, unit: 'g' },
  { key: 'dihedral', label: 'Wing dihedral', min: 0, max: 22, step: 1, unit: '°' },
  { key: 'fan', label: 'Hallway fans', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'vent', label: 'Floor vents', min: 0, max: 100, step: 1, unit: '%' },
] as const

const status: Record<Phase, string> = {
  ready: 'Ready for launch', launching: 'Folding airframe', flight: 'Flight in progress', landed: 'Touchdown recorded',
}

function Setting({ control, value, onChange }: {
  control: (typeof controls)[number]; value: number; onChange: (value: number) => void
}) {
  const { key, label, min, max, step, unit } = control
  const fill = (value - min) / (max - min) * 100
  return (
    <div className="setting">
      <div className="setting-label">
        <label htmlFor={key}>{label}</label>
        <output htmlFor={key}>{value.toFixed(step < 1 ? 1 : 0)} <span>{unit}</span></output>
      </div>
      <input id={key} type="range" min={min} max={max} step={step} value={value}
        aria-valuetext={value + ' ' + unit} style={{ '--fill': fill + '%' } as CSSProperties}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)} />
    </div>
  )
}

function Metric({ label, value, unit }: { label: string; value: string; unit: string }) {
  return <div className="metric"><dt>{label}</dt><dd>{value}<span>{unit}</span></dd></div>
}

export function App() {
  const [setup, setSetup] = useState<Setup>(defaults)
  const [phase, setPhase] = useState<Phase>('ready')
  const [flight, setFlight] = useState<Flight | null>(null)
  const [smoke, setSmoke] = useState(true)
  const [view, setView] = useState<View>('perspective')
  const [sound, setSound] = useState(false)
  const [available, setAvailable] = useState<boolean | null>(null)
  const [audioError, setAudioError] = useState(false)
  const [run, setRun] = useState(0)

  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof mountChamber>>(null)
  const audio = useRef<ReturnType<typeof createChamberAudio>>(null)
  const latest = useRef({ setup, smoke, view })
  const busy = phase === 'launching' || phase === 'flight'

  useEffect(() => {
    latest.current = { setup, smoke, view }
    audio.current?.setFan(setup.fan)
  }, [setup, smoke, view])

  useEffect(() => {
    const element = canvas.current!
    const scene = mountChamber(element, () => latest.current, (next, data) => {
      setPhase(next)
      setFlight(data)
    })
    engine.current = scene
    setAvailable(!!scene)
    const loseContext = (event: Event) => {
      event.preventDefault()
      setAvailable(false)
    }
    const restoreContext = () => setAvailable(true)
    element.addEventListener('webglcontextlost', loseContext)
    element.addEventListener('webglcontextrestored', restoreContext)
    return () => {
      scene?.dispose()
      void audio.current?.dispose()
      element.removeEventListener('webglcontextlost', loseContext)
      element.removeEventListener('webglcontextrestored', restoreContext)
    }
  }, [])

  async function toggleAudio() {
    audio.current ??= createChamberAudio()
    setAudioError(false)
    try {
      if (sound) await audio.current.mute()
      else await audio.current.enable(setup.fan)
      setSound(!sound)
    } catch {
      setAudioError(true)
    }
  }

  function launch() {
    if (!engine.current || busy || !available) return
    setRun((number) => number + 1)
    engine.current.launch()
    audio.current?.launch()
  }

  function reset() {
    engine.current?.reset()
    setSetup(defaults)
  }

  const distance = flight ? Math.hypot(flight.position.x, flight.position.z).toFixed(2) : '—'
  const serial = String(phase === 'ready' ? run + 1 : run).padStart(3, '0')

  return (
    <>
      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="brand">
            <span className="brand-mark"><Icon name="plane" size={22} /></span>
            <span>Paperwind<span className="brand-light"> Lab</span></span>
          </div>
          <div className="topbar-right">
            <span className="topbar-label">AERODYNAMICS WORKBENCH</span>
            <button className="sound-button" onClick={() => void toggleAudio()} aria-label="Chamber audio" aria-pressed={sound}
              title={sound ? 'Mute chamber audio' : 'Enable chamber audio'}>
              <Icon name={sound ? 'sound' : 'mute'} />
            </button>
          </div>
        </div>
      </header>

      {audioError && <p className="audio-error shell" role="status">Chamber audio is unavailable in this browser.</p>}
      <main className="shell">
        <section className="intro" aria-labelledby="page-title">
          <div>
            <p className="eyebrow"><span /> PAPER FLIGHT SIMULATOR</p>
            <h1 id="page-title">Wind tunnel</h1>
            <p className="subtitle">Tune your paper glider. See how it flies.</p>
          </div>
          <div className="run-id"><span>TEST RUN</span><strong>{serial}</strong></div>
        </section>

        <div className="workbench">
          <section className="viewer" aria-label="Wind tunnel view">
            <div className="viewer-head">
              <h2><Icon name="target" size={16} /> Test chamber</h2>
              <span className="chamber-status" role="status"><i />{available === null ? 'Starting chamber' : available ? status[phase] : 'Chamber offline'}</span>
            </div>
            <div className="viewport">
              <canvas ref={canvas} aria-label="Three-dimensional paper glider in the wind tunnel" />
              {available === false && <p className="viewport-message" role="status">This chamber requires WebGL 2.</p>}
              <div className="reticle" aria-hidden="true"><i /><i /><i /><i /></div>
              <div className="viewport-top" aria-hidden="true">
                <span className="viewport-tag">A–01</span>
                <span>TEST SECTION</span>
              </div>
              {phase === 'landed' && <div className="result" role="status">
                <span>LANDING DISTANCE</span><strong>{distance} <small>m</small></strong>
              </div>}
              <div className="viewport-bottom">
                <span className="flow-indicator"><span aria-hidden="true">←</span> HEADWIND</span>
                <div className="viewer-tools">
                  <button type="button" className="viewer-button" aria-pressed={smoke} onClick={() => setSmoke(!smoke)}>
                    <Icon name="smoke" size={16} /> Smoke
                  </button>
                  <button type="button" className="viewer-button" onClick={() => setView(view === 'side' ? 'perspective' : 'side')}
                    aria-label={'Camera view: ' + (view === 'side' ? 'Side' : 'Perspective')}>
                    <Icon name="view" size={16} /> {view === 'side' ? 'Side' : 'Perspective'}
                    <Icon name="chevron" size={13} />
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className="console" aria-labelledby="controls-title">
            <div className="console-head">
              <h2 id="controls-title"><Icon name="settings" size={17} /> Flight controls</h2>
              <button className="reset-button" onClick={reset} title="Reset settings and flight" aria-label="Reset settings and flight">
                <Icon name="reset" size={18} />
              </button>
            </div>
            <fieldset disabled={busy}>
              <legend>Airframe</legend>
              {controls.slice(0, 3).map((control) => <Setting key={control.key} control={control} value={setup[control.key]}
                onChange={(value) => setSetup({ ...setup, [control.key]: value })} />)}
            </fieldset>
            <fieldset disabled={busy}>
              <legend>Airflow</legend>
              {controls.slice(3).map((control) => <Setting key={control.key} control={control} value={setup[control.key]}
                onChange={(value) => setSetup({ ...setup, [control.key]: value })} />)}
            </fieldset>
            <div className="launch-area">
              <button type="button" className="launch-button" disabled={busy || !available} onClick={launch}>
                {phase === 'launching' ? 'Folding airframe' : phase === 'flight' ? 'Flight in progress' : phase === 'landed' ? 'Launch again' : 'Launch glider'}
                <Icon name="arrow" size={20} />
              </button>
            </div>
          </section>
        </div>

        <section className="telemetry" aria-labelledby="telemetry-title">
          <div className="telemetry-head">
            <h2 id="telemetry-title"><Icon name="signal" size={16} /> Flight telemetry</h2>
            <span className="telemetry-status">{busy ? 'RECORDING' : phase === 'landed' ? 'RUN COMPLETE' : 'STANDBY'}</span>
          </div>
          <dl className="metrics">
            <Metric label="Distance" value={distance} unit="m" />
            <Metric label="Airspeed" value={flight?.airspeed.toFixed(2) ?? '—'} unit="m/s" />
            <Metric label="Altitude" value={phase === 'landed' ? '0.00' : flight?.position.y.toFixed(2) ?? '—'} unit="m" />
            <Metric label="Angle of attack" value={flight ? (flight.alpha * 180 / Math.PI).toFixed(1) : '—'} unit="°" />
            <Metric label="Wing loading" value={wingLoading(setup.trim).toFixed(2)} unit="N/m²" />
            <Metric label="Flight time" value={flight?.time.toFixed(2) ?? '—'} unit="s" />
          </dl>
        </section>
      </main>

      <footer className="shell footer"><span>PAPERWIND LAB</span><span>DAY 28 <i /> FLIGHT EXPERIMENT</span></footer>
    </>
  )
}
