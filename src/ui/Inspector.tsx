import { useState, type CSSProperties, type RefObject } from 'react'
import { defaults, presets, type Setup } from '../physics/aero'
import { Icon } from './Icon'

const controls = {
  tuck: { label: 'Nose weight', min: 5, max: 95, unit: '%', hint: 'Tuck more paper into the nose to move the center of gravity forward.' },
  span: { label: 'Wingspan', min: 140, max: 310, unit: 'mm', hint: 'Distance between the outer wing folds, before bending the tips.' },
  dihedral: { label: 'Dihedral', min: -10, max: 23, unit: '°', hint: 'Angle of the wings above or below the horizontal.' },
  trim: { label: 'Winglet trim', min: -8, max: 20, unit: '°', hint: 'Bend the winglets and trailing edges to trim the glide.' },
  power: { label: 'Launch power', min: 20, max: 100, unit: '%', hint: 'Adjust the launcher tension and tunnel airspeed.' },
  pitch: { label: 'Launch pitch', min: -8, max: 24, unit: '°', hint: 'Initial angle of the launch arm above the floor.' },
} as const
type Control = keyof typeof controls
const templates = Object.entries(presets)
const airframeControls: Control[] = ['tuck', 'span', 'dihedral', 'trim']
const launchControls: Control[] = ['power', 'pitch']
const ticks = Array.from({ length: 41 }, (_, i) => 'M' + (i * 5) + ' 0v' + (i % 5 === 0 ? 5 : 2.5)).join('')

function Slider({ field, value, update }: { field: Control; value: number; update(value: number): void }) {
  const { label, min, max, unit, hint } = controls[field]
  const fraction = (value - min) / (max - min)
  const sign = unit === '°' && value > 0 ? '+' : ''
  return <div className="setting">
    <div className="setting-label">
      <label htmlFor={field} title={hint}>{label}</label>
      <output htmlFor={field}>{sign}{value}<span>{unit === 'mm' ? ' mm' : unit}</span></output>
    </div>
    <div className="slider" style={{ '--value': fraction } as CSSProperties}>
      <span className="track" />
      <svg viewBox="0 0 200 5" preserveAspectRatio="none" aria-hidden="true"><path d={ticks} /></svg>
      <input id={field} type="range" min={min} max={max} step="1" value={value}
        aria-valuetext={value + (unit === '°' ? ' degrees' : ' ' + unit)}
        onChange={(event) => update(event.currentTarget.valueAsNumber)} />
    </div>
  </div>
}

function Planform({ span, trim }: Setup) {
  const width = (span - 70) / 12
  const fold = 10 - trim * 0.18
  const outline = 'M0 -13 L' + width + ' ' + fold + 'l-1 3L0 10l-' + (width - 1) + ' 3-1-3Z'
  return <svg className="planform" viewBox="-20 -15 40 30" fill="none" aria-hidden="true">
    <g transform="rotate(49)">
      <path d={outline} fill="currentColor" fillOpacity=".10" />
      <path d={outline + ' M0 -13V10M0 -12l3 22M0 -12l-3 22'} stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
    </g>
  </svg>
}

type InspectorProps = {
  rail: RefObject<HTMLElement | null>
  setup: Setup
  change: (design: Setup) => void
  launch: () => void
  queued: boolean
  ready: boolean
  hidden: boolean
}

export function Inspector({ rail, setup, change, launch, ready, queued, hidden }: InspectorProps) {
  const [expanded, setExpanded] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const current = templates.find(([, design]) => (Object.keys(design) as (keyof Setup)[])
    .every((key) => design[key] === setup[key]))?.[0]
  function slider(field: Control) {
    return <Slider key={field} field={field} value={setup[field]}
      update={(value) => change({ ...setup, [field]: value })} />
  }
  return (
    <aside className="inspector matte" data-open={expanded} data-collapsed={collapsed}
      ref={rail} inert={hidden} aria-label="Airframe inspector">
      <button type="button" className="drawer-toggle" aria-expanded={expanded} aria-controls="airframe"
        onClick={() => setExpanded(!expanded)}>
        <Icon name="controls" /> <span>{expanded ? 'Airframe' : current ?? 'Custom fold'}</span><Icon name="down" size={16} />
      </button>
      <div className="section-head">
        <h2><button aria-controls="airframe" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
          <Icon name="controls" /> Airframe <Icon name="down" size={15} />
        </button></h2>
        <button className="icon-button restore" aria-label="Restore default settings" title="Restore default settings"
          onClick={() => change(defaults)}><Icon name="reset" size={17} /></button>
      </div>
      <div className="settings" id="airframe">
        <div className="templates" role="group" aria-label="Preset templates">
          {templates.map(([name, design]) => (
            <button key={name} type="button" className="preset" aria-pressed={name === current} onClick={() => change(design)}>
              <Planform {...design} /><span>{name}</span>
            </button>
          ))}
        </div>
        <div className="folds">
          {airframeControls.map(slider)}
        </div>
        <label className="stock">
          <span>Paper stock</span>
          <span className="select-wrap">
            <Icon name="layers" size={16} />
            <select id="stock" aria-label="Paper stock" value={setup.stock}
              onChange={(event) => change({ ...setup, stock: Number(event.currentTarget.value) as Setup['stock'] })}>
              <option value="80">80 gsm Copy Paper</option>
              <option value="120">120 gsm Heavyweight</option>
              <option value="160">160 gsm Cardstock</option>
            </select>
            <Icon name="down" size={14} />
          </span>
        </label>
        <div className="launcher">
          {launchControls.map(slider)}
        </div>
      </div>
      <div className="launch-slot">
        <button className="launch-button" disabled={!ready || hidden || queued} onClick={launch} aria-keyshortcuts="Space">
          <Icon name="plane" size={21} /><span>{queued ? 'Queued' : 'Launch'}</span><kbd>Space</kbd>
        </button>
      </div>
    </aside>
  )
}
