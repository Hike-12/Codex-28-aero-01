import * as THREE from 'three'
import type { Airframe } from '../physics/aero'
import { LAUNCH_HEIGHT } from '../physics/aero'
import { box, cylinder, decal, drawing, flat, instanceParts, tau, type Finishes } from './studio'

export const deckHeight = LAUNCH_HEIGHT - 0.154

function azimuthScale() {
  return drawing(768, 768, (c) => {
    c.translate(384, 384)
    c.fillStyle = '#252729'
    c.textAlign = 'center'
    c.font = '500 24px "JetBrains Mono", monospace'
    for (let i = 0; i < 180; i++) {
      c.fillRect(-1, -368, i % 5 ? 2 : 3, i % 5 ? 12 : 27)
      if (i % 15 === 0) c.fillText(String(i * 2).padStart(3, '0'), 0, -307)
      c.rotate(tau / 180)
    }
    c.fillStyle = '#e85d26'
    c.fillRect(-5, -373, 10, 38)
  })
}

export function createRig(m: Finishes) {
  const base = new THREE.Group()
  base.position.y = deckHeight
  flat(base, decal(m.shadow, 0.66), 0, 0.0004, 0, 0.201, 0.201)
  cylinder(base, m.rubber, 0, 0.002, 0, 0.062, 0.004)
  cylinder(base, m.steel, 0, 0.006, 0, 0.060, 0.005)
  cylinder(base, m.chrome, 0, 0.009, 0, 0.0595, 0.001)
  cylinder(base, m.graphite, 0, 0.010, 0, 0.059, 0.002)
  cylinder(base, m.alloy, 0, 0.012, 0, 0.057, 0.002)
  flat(base, decal(azimuthScale()), 0, 0.0131, 0, 0.114, 0.114)
  cylinder(base, m.rubber, 0, 0.015, 0, 0.043, 0.004)
  cylinder(base, m.signal, 0, 0.0175, 0, 0.042, 0.002)
  cylinder(base, m.graphite, 0, 0.021, 0, 0.042, 0.005)
  cylinder(base, m.steel, 0, 0.024, 0, 0.041, 0.001)
  cylinder(base, m.graphite, 0, 0.025, 0, 0.037, 0.002)
  for (let i = 0; i < 6; i++) {
    const x = 0.032 * Math.cos(tau * i / 6)
    const z = 0.032 * Math.sin(tau * i / 6)
    cylinder(base, m.chrome, x, 0.026, z, 0.0024, 0.001, true)
    cylinder(base, m.recess, x, 0.0266, z, 0.0013, 0.0002, true)
  }
  cylinder(base, m.rubber, 0, 0.031, 0, 0.022, 0.01)
  cylinder(base, m.alloy, 0, 0.045, 0, 0.0184, 0.019)
  for (let i = 0; i < 3; i++) cylinder(base, m.bolt, 0, 0.039 + i * 0.002, 0, 0.0186, 0.0006)
  cylinder(base, m.graphite, 0, 0.057, 0, 0.018, 0.005)
  cylinder(base, m.chrome, 0, 0.072, 0, 0.011, 0.029)
  cylinder(base, m.bolt, 0, 0.084, 0, 0.015, 0.009)
  for (const side of [-1, 1]) {
    box(base, m.alloy, 0, 0.104, side * 0.0105, 0.0125, 0.037, 0.006)
    for (const [z, radius, mat] of [[0.011, 0.009, m.steel], [0.015, 0.0068, m.rubber],
      [0.017, 0.004, m.chrome], [0.018, 0.002, m.bolt]] as const) {
      cylinder(base, mat, 0, 0.122, z * side, radius, 0.003).rotation.x = Math.PI / 2
    }
    box(base, m.signal, 0, 0.096, side * 0.0136, 0.0125, 0.0025, 0.0004)
  }

  const arm = new THREE.Group()
  const carriage = new THREE.Group()
  base.add(arm)
  arm.add(carriage)
  arm.position.y = LAUNCH_HEIGHT - deckHeight
  for (const side of [-1, 1]) {
    box(arm, m.graphite, -0.005, -0.028, side * 0.004, 0.051, 0.006, 0.005)
    box(arm, m.alloy, 0, -0.018, side * 0.0028, 0.026, 0.015, 0.004)
    box(arm, m.rubber, 0, -0.011, side * 0.0015, 0.026, 0.004, 0.002)
    box(carriage, m.signal, -0.025, -0.028, side * 0.005, 0.012, 0.007, 0.004)
  }
  instanceParts(base)
  instanceParts(arm)
  return {
    base,
    position(plane: Airframe, retract: number) {
      arm.rotation.z = plane.pitch
      base.position.y = deckHeight - retract * 0.167
      carriage.position.x = (17 - plane.speed) * 0.001
    },
  }
}
