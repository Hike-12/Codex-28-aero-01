export type Vector = { x: number; y: number; z: number }
export type Airflow = { fan: number; vent: number }
export type Setup = Airflow & { speed: number; trim: number; dihedral: number }
export type Flight = {
  position: Vector
  velocity: Vector
  pitch: number
  pitchRate: number
  roll: number
  rollRate: number
  time: number
  lift: number
  drag: number
  alpha: number
  airspeed: number
  landed: boolean
}

export const defaults: Setup = { speed: 8, trim: 1.5, dihedral: 8, fan: 40, vent: 25 }
export const STEP = 1 / 120
export const SPAN = 0.24
export const AREA = 0.019
export const LAUNCH_HEIGHT = 1.22
const gravity = 9.81
const density = 1.225
const radians = Math.PI / 180
const stall = 15 * radians
const chord = AREA / SPAN
const aspectRatio = SPAN ** 2 / AREA

export function wingLoading(trim: number) {
  return (0.0058 + trim / 1000) * gravity / AREA
}

export function windAt(x: number, y: number, z: number, t: number, air: Airflow): Vector {
  const fan = air.fan / 100
  const vent = air.vent / 100
  const envelope = Math.exp(-((x - 5) ** 2 / 13 + (y - 1.2) ** 2 / 1.8))
  const plume = Math.exp(-((x - 3.8) ** 2 / 1.9 + z ** 2 / 0.7)) * Math.exp(-Math.max(y, 0) / 1.3)
  return {
    x: -fan * (0.65 + 0.95 * envelope + 0.24 * envelope * Math.sin(t * 2.6 + x)),
    y: vent * 1.7 * plume + fan * 0.20 * envelope * Math.sin(t * 3.1 + x * 1.7 + z),
    z: fan * 0.48 * envelope * Math.sin(t * 2.2 - x * 0.85 + z),
  }
}

export function startFlight(setup: Setup): Flight {
  return {
    position: { x: 0, y: LAUNCH_HEIGHT, z: 0 },
    velocity: { x: setup.speed * Math.cos(5 * radians), y: setup.speed * Math.sin(5 * radians), z: 0 },
    pitch: 8 * radians, pitchRate: 0, roll: 0, rollRate: 0, time: 0,
    lift: 0, drag: 0, alpha: 0, airspeed: setup.speed, landed: false,
  }
}

export function advanceFlight(flight: Flight, setup: Setup): Flight {
  if (flight.landed) return flight
  const { position, velocity, pitch, roll, time } = flight
  const wind = windAt(position.x, position.y, position.z, time, setup)
  const u = velocity.x - wind.x
  const v = velocity.y - wind.y
  const w = velocity.z - wind.z
  const horizontal = Math.max(0.001, Math.hypot(u, w))
  const airspeed = Math.max(0.001, Math.hypot(horizontal, v))
  const rawAlpha = pitch - Math.atan2(v, u)
  const alpha = Math.atan2(Math.sin(rawAlpha), Math.cos(rawAlpha))
  const stalled = Math.max(0, Math.abs(alpha) - stall)
  const ground = Math.exp(-Math.max(0, position.y) / (SPAN * 0.55))
  const attachedFlow = Math.exp(-stalled * 8)
  const cl = (0.18 + 3.05 * Math.max(-stall, Math.min(stall, alpha))) * attachedFlow
    + 0.55 * Math.sin(2 * alpha) * (1 - attachedFlow)
  const cd = 0.043 + cl ** 2 / (Math.PI * 0.75 * aspectRatio) * (1 - 0.61 * ground) + 1.05 * Math.sin(alpha) ** 2 * (1 - attachedFlow)
  const pressureArea = 0.5 * density * airspeed ** 2 * AREA
  const lift = pressureArea * cl * (1 + 0.12 * ground)
  const drag = pressureArea * cd
  const mass = wingLoading(setup.trim) * AREA / gravity
  const nx = u / horizontal
  const nz = w / horizontal
  const verticalLift = lift * Math.cos(roll)
  const sideLift = lift * Math.sin(roll)
  const nextVelocity = {
    x: velocity.x + STEP * (-verticalLift * v * nx / airspeed - sideLift * nz - drag * u / airspeed) / mass,
    y: velocity.y + STEP * (verticalLift * horizontal / airspeed / mass - drag * v / airspeed / mass - gravity),
    z: velocity.z + STEP * (-verticalLift * v * nz / airspeed + sideLift * nx - drag * w / airspeed) / mass,
  }

  // Positive static margin puts the pressure center aft of the center of gravity.
  const staticMargin = 0.025 + setup.trim * 0.035
  const trimMoment = 0.026 - setup.trim * 0.003
  const moment = pressureArea * chord * (trimMoment * attachedFlow - staticMargin * cl - (1 - attachedFlow) * 0.24 * Math.sin(alpha))
  const inertia = mass * 0.23 ** 2 / 12
  const pitchRate = flight.pitchRate + STEP * (moment / inertia - flight.pitchRate * (2.5 + airspeed * 0.58))
  const dihedral = setup.dihedral * radians
  const slip = Math.atan2(w, Math.max(u, 0.01))
  const rollRate = flight.rollRate + STEP * (-roll * (2 + dihedral * 29) - slip * dihedral * 23 - flight.rollRate * 4.8)
  const nextPosition = {
    x: position.x + nextVelocity.x * STEP,
    y: position.y + nextVelocity.y * STEP,
    z: position.z + nextVelocity.z * STEP,
  }
  const landed = nextPosition.y <= 0.035
  if (landed) {
    const fraction = (position.y - 0.035) / (position.y - nextPosition.y)
    nextPosition.x = position.x + (nextPosition.x - position.x) * fraction
    nextPosition.z = position.z + (nextPosition.z - position.z) * fraction
    nextPosition.y = 0.035
  }

  return {
    position: nextPosition, velocity: nextVelocity, pitch: pitch + pitchRate * STEP, pitchRate,
    roll: roll + rollRate * STEP, rollRate, time: time + STEP, lift, drag, alpha, airspeed, landed,
  }
}
