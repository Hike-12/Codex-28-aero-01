export type Vector = { x: number; y: number; z: number }
export type PaperStock = 80 | 120 | 160
export type Setup = {
  tuck: number
  span: number
  dihedral: number
  trim: number
  stock: PaperStock
  power: number
  pitch: number
}

export const presets = {
  'Needle Dart':     { tuck: 68, span: 156, dihedral: 4, trim: 2, stock: 120, power: 88, pitch: 10 },
  'Thermal Glider':  { tuck: 38, span: 248, dihedral: 8, trim: 4, stock: 80, power: 68, pitch: 6 },
  'Trick Boomerang': { tuck: 16, span: 216, dihedral: -6, trim: 16, stock: 80, power: 76, pitch: 20 },
  'Heavy Stunt':     { tuck: 77, span: 194, dihedral: 13, trim: 10, stock: 160, power: 97, pitch: 15 },
} satisfies Record<string, Setup>
export const defaults: Setup = presets['Thermal Glider']

export const STEP = 1 / 360
export const DEG = Math.PI / 180
export const LAUNCH_HEIGHT = 1.65
export const HALF_HALL = 8
export const CEILING = 11
export const gravity = 9.81
const density = 1.225

// Positions are shared by the hall's fixtures and their velocity fields, in metres.
export const vents = [7, 26, 48, 68, 93, 113, 133, 153]
export const fans = [21, 43, 79, 105, 142]
export const gates = [14, 34, 60, 87, 124, 148]

// Allow one folded wing between the centre of mass and the grate or rib.
export const gateClearance = { halfWidth: 2.10, face: 5.55, top: 7.50 }
export const sideLimit = HALF_HALL - 1.02
export const braceLimit = 15

export function turbineAt(x: number) {
  return gates.find(station => Math.abs(station - x) < gateClearance.halfWidth - 1e-9)
}

function contact(previous: Vector, p: Vector, velocity: Vector) {
  if (p.x < 0 && velocity.x < 0) {
    p.x = 0
    velocity.x *= -0.22
  }
  if (p.y >= CEILING - 0.9) {
    p.y = CEILING - 0.9
    velocity.y *= -0.22
  }
  const side = Math.sign(p.z)
  if (Math.abs(p.z) > sideLimit) {
    p.z = side * sideLimit
    velocity.z *= -0.24
  }
  // The upper corners of each structural bay have a 45 degree brace.
  const overlap = Math.abs(p.z) + p.y - braceLimit
  if (overlap > 0) {
    const impulse = Math.max(0, velocity.y + side * velocity.z) * 0.61
    p.y -= overlap / 2
    p.z -= side * overlap / 2
    velocity.y -= impulse
    velocity.z -= side * impulse
  }
  const { halfWidth, face, top } = gateClearance
  if (Math.abs(p.z) <= face || p.y >= top) return
  const station = turbineAt(p.x)
  if (station === undefined) return
  // Rebound from the face crossed during this substep. The upper lip is bevelled inward.
  if (Math.abs(previous.z) <= face) {
    p.z = side * face
    velocity.z *= -0.24
  } else if (previous.y >= top) {
    p.y = top
    velocity.y *= -0.18
    velocity.z = -side * Math.max(0.9, Math.abs(velocity.z) * 0.5)
  } else {
    p.x = station + Math.sign(previous.x - station) * halfWidth
    velocity.x *= -0.22
  }
}

export function airframe(setup: Setup) {
  const tuck = setup.tuck / 100
  const span = setup.span / 1000
  const length = 0.324 - 0.285 * span - 0.026 * tuck
  const area = length * span * 0.587
  const chord = area / span
  const aspect = span ** 2 / area
  const dihedral = setup.dihedral * DEG
  const stiffness = (setup.stock / 80) ** 1.6
  const trim = setup.trim * DEG
  const mass = 0.210 * 0.297 * setup.stock / 1000
  const cp = -0.012 - 0.024 * (span - 0.22)
  const cg = cp + (0.038 + tuck * 0.138) * chord
  const speed = 3 + setup.power * 0.215
  const stall = (13.5 + 1.25 * aspect - Math.abs(setup.trim) * 0.14) * DEG
  const twist = Math.max(0, -dihedral) * Math.max(0, trim) * 2.8
  const groundHeight = Math.max(0.027, -Math.sin(dihedral) * span * 0.5 - Math.min(trim, 0) * 0.022)
  return {
    tuck, span, length, area, aspect, chord, dihedral, trim, mass, stiffness, cp, cg, speed, stall, twist,
    groundHeight, pitch: setup.pitch * DEG, loading: mass * gravity / area,
  }
}

export type Airframe = ReturnType<typeof airframe>
export type Forces = { lift: number; drag: number; alpha: number; risk: number; airspeed: number }
export type Flight = Forces & {
  position: Vector
  velocity: Vector
  pitch: number
  pitchRate: number
  roll: number
  rollRate: number
  yaw: number
  time: number
  landed: boolean
}

function column(x: number, stations: number[], width: number) {
  for (const station of stations) {
    const dx = (x - station) / width
    if (Math.abs(dx) < 3) return Math.exp(-dx * dx)
  }
  return 0
}

// The thermal blowers run a one-minute duty cycle, synchronized to release.
// A four-second coast-down lets a glider circling one vent lose its lift naturally.
export function ventPower(time: number) {
  const phase = time % 60
  const idle = Math.max(0, Math.min(1, (phase - 32) / 4, (60 - phase) / 4))
  return 1 - idle * idle * (3 - 2 * idle)
}

export function windAt({ x, y, z }: Vector, time: number): Vector {
  const jet = ventPower(time) * column(x, vents, 1.5) * Math.exp(-0.12 * y - (z / 2.3) ** 2)
  const down = column(x, fans, 1.7) * Math.exp(-((z / 3.2) ** 2))
  const gate = column(x, gates, 1.3)
  const gust = Math.sin(time * 3.2 + 1.8 * x + 0.7 * z)
  return {
    x: 0.16 * gust * (jet + gate),
    y: jet * (4.4 + 0.34 * gust) - down * (1.25 + 0.08 * y + 0.25 * gust),
    z: gate * (2.2 + gust * 0.48) * Math.sin(x * 0.16) + 0.12 * gust * (jet + down),
  }
}

function forces(plane: Airframe, alpha: number, airspeed: number, height: number): Forces {
  const risk = Math.abs(alpha) / plane.stall
  const separation = 1 - Math.exp(-Math.max(0, risk - 1) * 2.4)
  const ground = Math.exp(-Math.max(0, height) / (plane.span * 0.38))
  const slope = 2 * Math.PI * plane.aspect / (2 + Math.sqrt(4 + plane.aspect ** 2))
  const attached = 0.017 + slope * Math.max(-plane.stall, Math.min(plane.stall, alpha)) - 0.035 * plane.trim
  const cl = (attached * (1 - separation) + 0.67 * Math.sin(2 * alpha) * separation) * Math.cos(plane.dihedral)
  const induced = cl * cl / (Math.PI * plane.aspect * 0.81) * (1 - 0.71 * ground)
  const parasitic = 0.008 + 0.0018 / plane.stiffness + 0.004 * plane.tuck + 0.15 * plane.trim ** 2
  const cd = parasitic + induced + 1.09 * Math.sin(alpha) ** 2 * separation
  const qArea = 0.5 * density * airspeed ** 2 * plane.area
  return { airspeed, alpha, risk, lift: qArea * cl * (1 + 0.09 * ground), drag: qArea * cd }
}

export function tunnelForces(plane: Airframe) {
  return forces(plane, plane.pitch, plane.speed, LAUNCH_HEIGHT)
}

export function startFlight(plane: Airframe): Flight {
  const velocity = { x: plane.speed * Math.cos(plane.pitch), y: plane.speed * Math.sin(plane.pitch), z: 0 }
  return {
    ...forces(plane, 0, plane.speed, LAUNCH_HEIGHT),
    position: { x: 0, y: LAUNCH_HEIGHT, z: 0 }, velocity, pitch: plane.pitch,
    pitchRate: 0, roll: 0, rollRate: 0, yaw: 0, time: 0, landed: false,
  }
}

// Semi-implicit Euler integration. World X is downrange, Y up and Z starboard.
export function advanceFlight(flight: Flight, plane: Airframe): Flight {
  if (flight.landed) return flight
  const { position, velocity, pitch, roll, yaw, time } = flight
  const wind = windAt(position, time)
  const u = velocity.x - wind.x
  const v = velocity.y - wind.y
  const w = velocity.z - wind.z
  const horizontal = Math.max(0.001, Math.hypot(u, w))
  const speed = Math.max(0.001, Math.hypot(horizontal, v))
  const pathAngle = Math.atan2(v, horizontal)
  const alpha = Math.atan2(Math.sin(pitch - pathAngle), Math.cos(pitch - pathAngle))
  const aero = forces(plane, alpha, speed, position.y)
  const nx = u / horizontal
  const nz = w / horizontal
  const normal = aero.lift * Math.cos(roll)
  const lateral = aero.lift * Math.sin(roll)
  const along = -(aero.drag * horizontal + normal * v) / speed
  const next = {
    x: velocity.x + (along * nx - lateral * nz) / plane.mass * STEP,
    y: velocity.y + ((normal * horizontal - aero.drag * v) / (speed * plane.mass) - gravity) * STEP,
    z: velocity.z + (along * nz + lateral * nx) / plane.mass * STEP,
  }

  const qArea = 0.5 * density * speed ** 2 * plane.area
  const inertia = plane.mass * plane.length ** 2 / 12
  const separated = Math.min(1, Math.max(0, aero.risk - 1))
  // Aeroelastic washout reduces the reflex moment at high dynamic pressure.
  const flex = 1 + qArea / (plane.mass * gravity * (14 + 4 * plane.stiffness))
  const reflex = (0.005 + plane.trim * 0.065) * (1 - separated) / flex
  const moment = (plane.cp - plane.cg) * aero.lift + qArea * plane.chord * (reflex - 0.18 * separated * Math.sin(alpha))
  const damping = 0.36 * qArea * plane.chord ** 2 / speed
  const pitchRate = (flight.pitchRate + STEP * moment / inertia) / (1 + STEP * damping / inertia)
  const nextPitch = pitch + pitchRate * STEP
  const slip = Math.atan2(w * Math.cos(yaw) - u * Math.sin(yaw), u * Math.cos(yaw) + w * Math.sin(yaw))
  const rollTorque = plane.twist * 0.007 - plane.dihedral * slip * 0.018 - (0.003 + plane.dihedral * 0.015) * roll
  const rollAcceleration = qArea * plane.span * rollTorque / (plane.mass * plane.span ** 2 / 14)
  const rollRate = (flight.rollRate + STEP * rollAcceleration) / (1 + STEP * (2 + speed * 0.7))
  const nextPosition = { x: position.x + next.x * STEP, y: position.y + next.y * STEP, z: position.z + next.z * STEP }

  contact(position, nextPosition, next)
  const landed = nextPosition.y <= plane.groundHeight
  const fraction = landed ? (position.y - plane.groundHeight) / (position.y - nextPosition.y) : 1
  if (landed) {
    nextPosition.x = position.x + next.x * STEP * fraction
    nextPosition.z = position.z + next.z * STEP * fraction
    nextPosition.y = plane.groundHeight
  }
  return {
    ...aero, position: nextPosition, velocity: next, pitchRate,
    pitch: Math.abs(nextPitch) <= Math.PI ? nextPitch : Math.atan2(Math.sin(nextPitch), Math.cos(nextPitch)),
    roll: roll + rollRate * STEP, rollRate, yaw: yaw + STEP * slip * (3 + speed * 0.75),
    time: time + STEP * fraction, landed,
  }
}
