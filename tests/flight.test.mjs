import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CEILING, HALF_HALL, STEP, advanceFlight, airframe, defaults, presets,
  startFlight, tunnelForces, windAt, vents, fans, gates, gateClearance, sideLimit, braceLimit,
} from '../src/physics/aero.ts'

function fly(setup) {
  const plane = airframe(setup)
  let state = startFlight(plane)
  for (let i = 0; !state.landed && i < 60 / STEP; i++) {
    state = advanceFlight(state, plane)
    const { x, y, z } = state.position
    assert.ok(x >= 0 && y >= plane.groundHeight && y < CEILING && Math.abs(z) < HALF_HALL)
    assert.ok(Math.abs(z) <= sideLimit && Math.abs(z) + y <= braceLimit + 1e-8)
    assert.ok(Math.abs(state.pitch) <= Math.PI)
  }
  assert.ok(state.landed, JSON.stringify(setup))
  assert.equal(state.position.y, plane.groundHeight)
  assert.equal(advanceFlight(state, plane), state)
  return state
}

test('all four templates produce repeatable, distinct touchdowns', () => {
  const distances = new Set()
  for (const setup of Object.values(presets)) {
    const first = fly(setup)
    assert.deepEqual(fly(setup), first)
    distances.add(first.position.x.toFixed(2))
  }
  assert.equal(distances.size, 4)
})

test('stock, span and tuck change mass, loading, aspect and static margin', () => {
  const base = airframe(defaults)
  const heavy = airframe({ ...defaults, stock: 160 })
  assert.equal(heavy.mass, base.mass * 2)
  assert.equal(heavy.loading, base.loading * 2)
  assert.ok(heavy.stiffness > base.stiffness)
  const dart = airframe({ ...defaults, span: 140 })
  assert.ok(dart.aspect < base.aspect && dart.loading > base.loading)
  const nose = airframe({ ...defaults, tuck: 95 })
  assert.ok(nose.cg - nose.cp > base.cg - base.cp)
})

test('negative incidence reverses lift, and stall increases drag', () => {
  const sample = pitch => tunnelForces(airframe({ ...defaults, pitch }))
  assert.ok(sample(-6).lift < 0)
  assert.ok(sample(6).lift > 0)
  assert.ok(sample(6).risk < 1 && sample(24).risk > 1)
  assert.ok(sample(24).drag > sample(6).drag)
})

test('ground effect increases lift and reduces induced drag at the same incidence', () => {
  const plane = airframe(defaults)
  function forces(y) {
    const state = startFlight(plane)
    state.position.y = y
    state.velocity = { x: 8, y: 0, z: 0 }
    return advanceFlight(state, plane)
  }
  const low = forces(0.06)
  const high = forces(3)
  assert.ok(low.lift > high.lift && low.drag < high.drag)
})

test('the vent, ceiling fan and turbine fields act at their physical locations', () => {
  const wind = x => windAt({ x, y: 1.65, z: 0 }, 0)
  assert.ok(wind(vents[0]).y > 3)
  assert.ok(wind(fans[0]).y < -1)
  assert.ok(Math.abs(wind(gates[0]).z) > 1)
  assert.deepEqual(Object.values(wind(0)).map(Math.abs), [0, 0, 0])
})

test('a banked glider rebounds from the solid turbine casing', () => {
  const plane = airframe(defaults)
  const { halfWidth, face } = gateClearance
  const x = gates[0]
  const front = startFlight(plane)
  front.position = { x: x - halfWidth - 0.001, y: 2, z: face + 0.6 }
  const bounce = advanceFlight(front, plane)
  assert.equal(bounce.position.x, x - halfWidth)
  assert.ok(bounce.velocity.x < 0)
  const side = startFlight(plane)
  side.position = { x, y: 2, z: -face + 0.001 }
  side.velocity.z = -4
  const deflection = advanceFlight(side, plane)
  assert.equal(deflection.position.z, -face)
  assert.ok(deflection.velocity.z > 0)
})

test('a tightly circling glider descends as the vent coasts down', () => {
  const vent = { x: vents[0], y: 1.65, z: 0 }
  assert.ok(windAt(vent, 30).y > 3)
  assert.equal(windAt(vent, 40).y, 0)
  assert.ok(windAt(vent, 60).y > 3)
  fly({ tuck: 5, span: 186, dihedral: -4, trim: 20, stock: 80, pitch: 8, power: 80 })
})

test('extreme folds remain stable, including a long trim capable of clearing 150 m', () => {
  for (const span of [140, 310]) for (const stock of [80, 160]) {
    for (const tuck of [5, 95]) for (const dihedral of [-10, 23]) {
      for (const trim of [-8, 20]) for (const pitch of [-8, 24]) {
        fly({ span, stock, tuck, dihedral, trim, pitch, power: 100 })
      }
    }
  }
  const long = fly({ tuck: 5, span: 268, dihedral: 6, trim: 3, stock: 160, pitch: 15, power: 95 })
  assert.ok(long.position.x > 150)
})
