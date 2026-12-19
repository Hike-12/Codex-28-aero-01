import { DEG, airframe, tunnelForces, type Setup } from '../physics/aero'
import { pathSampleRate } from '../physics/record'
import type { CameraView } from './camera'
import type { Snapshot } from './chamberScene'

function Metric({
  label,
  value,
  unit,
  alert = false,
}: {
  label: string
  value: string
  unit?: string
  alert?: boolean
}) {
  return (
    <div className="metric" data-alert={alert}>
      <dt>{label}</dt>
      <dd>
        {value}
        {unit && <span>{unit}</span>}
      </dd>
    </div>
  )
}

function FlightProfile({ profile, duration }: { profile: NonNullable<Snapshot['profile']>; duration: number }) {
  const { path, peak } = profile
  const samples = path.map(({ y }, i) => {
    const t = i === path.length - 1 ? duration : i / pathSampleRate
    return ((t / duration) * 300).toFixed(2) + ',' + (38 - (y * 35) / peak).toFixed(2)
  })
  const interval = duration > 12 ? 5 : 1
  const ticks = Array.from(
    { length: Math.floor(duration / interval) },
    (_, i) => 'M' + ((((i + 1) * interval) / duration) * 300).toFixed(2) + ' 36v6'
  ).join('')
  return (
    <svg
      className="profile"
      role="img"
      aria-label={'Altitude over time, ticks every ' + (interval === 1 ? 'second' : 'five seconds')}
      viewBox="0 0 300 44"
      preserveAspectRatio="none"
      fill="none"
    >
      <path d={'M0 1V38H300M300 1V38' + ticks} stroke="currentColor" vectorEffect="non-scaling-stroke" />
      <polyline points={samples.join(' ')} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function Telemetry({ snapshot, setup, view }: { snapshot: Snapshot; setup: Setup; view: CameraView }) {
  const { flight, profile, newBest } = snapshot
  if (profile && flight) {
    return (
      <section className="result" role="status">
        <div className="distance" data-record={newBest}>
          <span>{newBest ? 'New personal best' : 'Landing distance'}</span>
          <strong>
            {flight.position.x.toFixed(2)}
            <small> m</small>
          </strong>
        </div>
        <dl>
          <Metric label="Airtime" value={flight.time.toFixed(2)} unit="s" />
          <Metric label="Peak altitude" value={profile.peak.toFixed(2)} unit="m" />
        </dl>
        <FlightProfile profile={profile} duration={flight.time} />
      </section>
    )
  }

  const forces = flight ?? tunnelForces(airframe(setup))
  const risk = Math.min(100, Math.round(100 * forces.risk))
  const ratio = forces.drag > 0 ? forces.lift / forces.drag : 0
  const down = flight?.landed
  return (
    <section aria-label="Live telemetry" className="telemetry">
      <dl>
        <Metric label="L/D ratio" value={down ? '—' : ratio.toFixed(2)} />
        <Metric
          label={!down && forces.risk >= 1 ? 'Stall' : 'Stall risk'}
          value={down ? '—' : String(risk)}
          unit={down ? '' : '%'}
          alert={!down && risk >= 80}
        />
        <Metric label="Airspeed" value={(down ? 0 : forces.airspeed).toFixed(1)} unit="m/s" />
        <Metric label="Distance" value={(flight?.position.x ?? 0).toFixed(2)} unit="m" />
        {flight && <Metric label="Altitude" value={(down ? 0 : flight.position.y).toFixed(2)} unit="m" />}
        {view === 'side' && flight && <Metric label="Pitch" value={(flight.pitch / DEG).toFixed(1)} unit="°" />}
      </dl>
    </section>
  )
}
