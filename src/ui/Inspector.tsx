import type { CSSProperties } from 'react'
import { defaults, presets, type Setup } from '../physics/aero'
import { Icon } from './Icon'
import { PaperStockPicker } from './PaperStock'

const controls = {
  tuck: { label: 'Nose weight', min: 5, max: 95, unit: '%', hint: 'Tuck more paper into the nose to move the center of gravity forward.' },
  span: { label: 'Wingspan', min: 140, max: 310, unit: 'mm', hint: 'Distance between the outer wing folds, before bending the tips.' },
  dihedral: { label: 'Dihedral', min: -10, max: 23, unit: '°', hint: 'Angle of the wings above or below the horizontal.' },
  trim: { label: 'Winglet trim', min: -8, max: 20, unit: '°', hint: 'Bend the winglets and trailing edges to trim the glide.' },
  power: { label: 'Launch power', min: 20, max: 100, unit: '%', hint: 'Adjust the launcher tension and tunnel airspeed.' },
  pitch: { label: 'Launch pitch', min: -8, max: 24, unit: '°', hint: 'Initial angle of the launch arm above the floor.' },
} as const
type Control = keyof typeof controls
const templates = Object.keys(presets) as (keyof typeof presets)[]

export function selectedPreset(setup: Setup) {
  return templates.find((name) => (Object.keys(setup) as (keyof Setup)[])
    .every((key) => presets[name][key] === setup[key]))
}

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
      <svg viewBox="0 0 200 5" preserveAspectRatio="none" aria-hidden="true"><path d={ticks} /></svg>
      <span className="track" /><span className="thumb" />
      <input id={field} type="range" min={min} max={max} step="1" value={value}
        aria-valuetext={value + (unit === '°' ? ' degrees' : ' ' + unit)}
        onChange={(event) => update(event.currentTarget.valueAsNumber)} />
    </div>
  </div>
}

// Draw each airframe as two mirrored halves. The outboard stripe picks up the wing print.
const profiles = {
  'Needle Dart': {
    wing: 'M0 2 11 38 2 33 0 36Z',
    crease: 'M0 2 2 33 4 34 0 11Z',
    tip: 'M0 2 11 38 9 37Z',
  },
  'Thermal Glider': {
    wing: 'M0 3 22 29 21 36 3 33 0 35Z',
    crease: 'M0 3 3 33 6 33.5Z',
    tip: 'M0 3 22 29 21 36 18 35.5 19 29Z',
  },
  'Trick Boomerang': {
    wing: 'M0 4 20 28 21 36 3 25 0 29Z',
    crease: 'M0 4 3 25 7 27.5Z',
    tip: 'M0 4 20 28 21 36 18 34 17 28Z',
  },
  'Heavy Stunt': {
    wing: 'M0 3H2L14 24 16 37 3 33 0 37Z',
    crease: 'M0 5 3 33 6 34Z',
    tip: 'M15 32 16 37 3 33 3 29Z',
  },
}

function Planform({ name }: { name: keyof typeof profiles }) {
  const { wing, crease, tip } = profiles[name]
  return <svg className="planform" viewBox="-24 0 48 40" aria-hidden="true" stroke="currentColor"
    fill="currentColor" strokeWidth="1.25" strokeLinejoin="round">
    {[-1, 1].map((side) => (
      <g key={side} transform={'scale(' + side + ' 1)'}>
        <path d={wing} fillOpacity=".06" />
        <path d={crease} fillOpacity=".28" strokeWidth=".85" />
        <path className="wing-print" d={tip} strokeWidth=".75" />
      </g>
    ))}
  </svg>
}

type InspectorProps = {
  setup: Setup
  change: (design: Setup) => void
  hidden: boolean
  collapsed: boolean
  toggle: () => void
}

export function Inspector({ setup, change, hidden, collapsed, toggle }: InspectorProps) {
  const current = selectedPreset(setup)
  function slider(field: Control) {
    return <Slider key={field} field={field} value={setup[field]}
      update={(value) => change({ ...setup, [field]: value })} />
  }
  const restore = <button className="icon-button restore" aria-label="Restore default settings" title="Restore default settings"
    onClick={() => change(defaults)}><Icon name="reset" size={18} /></button>
  return (
    <aside className="inspector" inert={hidden} aria-label="Airframe inspector">
      <div className="section-head">
        <h2><button aria-controls="airframe" aria-expanded={!collapsed} onClick={toggle}>
          Airframe <Icon name="down" size={16} />
        </button></h2>
        {restore}
      </div>
      <div className="settings" id="airframe">
        <div className="templates" role="group" aria-label="Preset templates">
          {templates.map((name) => (
            <button key={name} type="button" className="preset" aria-pressed={name === current} onClick={() => change(presets[name])}>
              <Planform name={name} /><span>{name}</span>
            </button>
          ))}
        </div>
        <div className="folds">
          {airframeControls.map(slider)}
        </div>
        <div className="stock">
          <label htmlFor="stock">Paper stock</label>
          <PaperStockPicker value={setup.stock} change={stock => change({ ...setup, stock })} />
          {restore}
        </div>
        <div className="launcher">
          {launchControls.map(slider)}
        </div>
      </div>
    </aside>
  )
}
