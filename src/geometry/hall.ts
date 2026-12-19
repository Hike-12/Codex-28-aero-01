import * as THREE from 'three'
import { CEILING, HALF_HALL, fans, gates, ventPower, vents } from '../physics/aero'
import { createAir } from '../shaders/air'
import { box, cylinder, decal, drawing, flat, instanceParts, material, panel, tau, type Finishes } from './studio'
import { bay, concreteWall, hallLength, rangeMarkings, runway } from './hallSurfaces'

function turbines(shell: THREE.Group, m: Finishes) {
  const ring = new THREE.TorusGeometry(0.91, 0.048, 8, 48)
  const blade = new THREE.Shape()
  blade.moveTo(-0.09, 0.1)
  blade.quadraticCurveTo(-0.19, 0.54, -0.035, 0.88)
  blade.quadraticCurveTo(0.14, 0.85, 0.29, 0.77)
  blade.quadraticCurveTo(0.04, 0.49, 0.09, 0.12)
  const vane = new THREE.ShapeGeometry(blade)
  const rotors: THREE.Group[] = []
  const bladeFinish = material(0x575e61, 0.47, 0.39)
  bladeFinish.side = THREE.DoubleSide
  function fan(x: number, y: number, z: number, radius: number, ceiling: boolean) {
    const frame = new THREE.Group()
    frame.position.set(x, y, z)
    frame.scale.setScalar(radius)
    if (ceiling) frame.rotation.x = Math.PI / 2
    else if (z > 0) frame.rotation.y = Math.PI
    shell.add(frame)
    cylinder(frame, m.graphite, 0, 0, -0.169, 1, 0.31).rotation.x = Math.PI / 2
    cylinder(frame, m.recess, 0, 0, 0.003, 0.912, 0.025).rotation.x = Math.PI / 2
    frame.add(new THREE.Mesh(ring, m.alloy))
    const rotor = new THREE.Group()
    frame.add(rotor)
    rotors.push(rotor)
    for (let j = 0; j < 8; j++) {
      const part = new THREE.Mesh(vane, bladeFinish)
      part.rotation.order = 'ZXY'
      part.rotation.z = tau * j / 8
      part.rotation.y = 0.18
      part.position.z = 0.076
      rotor.add(part)
    }
    instanceParts(rotor)
    cylinder(frame, m.steel, 0, 0, 0.1, 0.19, 0.20).rotation.x = Math.PI / 2
    cylinder(frame, m.signal, 0, 0, 0.202, 0.111, 0.018).rotation.x = Math.PI / 2
    for (let i = -3; i <= 3; i++) {
      box(frame, m.graphite, i * 0.24, 0, 0.157, 0.014, 1.88 * Math.sqrt(1 - (i * 0.24) ** 2), 0.014)
    }
    // Collect the static parts before attach reparents them and changes frame.children.
    const staticParts = frame.children.filter(part => part !== rotor)
    for (const part of staticParts) shell.attach(part)
  }

  for (const x of fans) {
    // Recess the impeller into its skylight bay, above the flight envelope.
    box(shell, m.steel, x, CEILING - 0.22, 0, 0.35, 0.22, HALF_HALL * 2)
    for (const side of [-1, 1]) {
      box(shell, m.graphite, x, CEILING - 0.36, side * 1.74, 0.24, 0.4, 0.21)
      box(shell, m.signal, x, CEILING - 0.54, side * 1.74, 0.25, 0.08, 0.22)
    }
    fan(x, CEILING - 0.36, 0, 1.66, true)
  }
  const shadow = decal(m.shadow, 0.65)
  for (const x of gates) {
    for (const side of [-1, 1]) {
      const z = side * 6.8
      flat(shell, shadow, x, 0.003, z, 6.8, 5.6)
      box(shell, m.steel, x, 0.09, z, 3.86, 0.18, 1.2)
      box(shell, m.graphite, x, 3.56, z, 3.7, 7.12, 0.78)
      box(shell, m.steel, x, 7.18, z, 3.76, 0.2, 1.15)
      box(shell, m.signal, x - 1.875, 3.56, z, 0.062, 6.95, 0.398)
      box(shell, m.lamp, x - 1.89, 3.56, z - side * 0.43, 0.034, 6.95, 0.06)
      for (const height of [1.86, 5.21]) fan(x, height, z - side * 0.7, 1.48, false)
    }
  }
  return rotors
}

function thermalGrids(group: THREE.Group, m: Finishes) {
  for (const x of vents) {
    box(group, m.graphite, x, 0.004, 0, 2.05, 0.008, 3.82)
    for (let i = 0; i < 24; i++) {
      box(group, m.steel, x - 0.954 + i * 0.083, 0.012, 0, 0.041, 0.014, 3.73)
    }
    for (const side of [-1, 1]) {
      box(group, m.signal, x, 0.016, side * 1.92, 2.16, 0.018, 0.07)
      box(group, m.alloy, x + side * 1.02, 0.014, 0, 0.038, 0.014, 3.82)
    }
  }
}

export function createHall(m: Finishes) {
  const group = new THREE.Group()
  const shell = new THREE.Group()
  const air = createAir()
  const mid = hallLength / 2
  const width = 2 * HALF_HALL
  const wall = concreteWall()
  const pillar = material(0xb2b4b1, 0, 0.85)
  const roof = material(0x82888a, 0.06, 0.79)
  const glass = new THREE.MeshBasicMaterial({ color: 0xe3edf0 })
  const skylight = new THREE.MeshBasicMaterial({ color: 0xfffdf5 })
  const floor = flat(shell, runway(), mid, 0, 0, hallLength, width)
  floor.receiveShadow = true
  flat(shell, pillar, -2.01, 0, 0, 4.02, width)
  box(shell, roof, mid, CEILING + 0.13, 0, hallLength + 10, 0.26, width)
  box(shell, pillar, -3.6, 5.5, 0, 0.3, CEILING, width)
  box(shell, pillar, hallLength, 5.5, 0, 0.3, CEILING, width)
  const number = decal(drawing(512, 192, (c) => {
    c.fillStyle = '#42494a'
    c.font = 'bold 165px "Space Grotesk", Arial, sans-serif'
    c.fillText('150', 44, 154)
    c.fillStyle = '#e85d26'
    c.fillRect(344, 42, 10, 110)
  }))
  for (const side of [-1, 1]) {
    const z = HALF_HALL * side
    panel(shell, wall, mid, CEILING * 0.5, z, hallLength, CEILING).rotation.y = side < 0 ? 0 : Math.PI
    panel(shell, number, 151.8, 4, z * 0.997, 3.5, 1.25).rotation.y = side < 0 ? 0 : Math.PI
    box(shell, pillar, -1.8, CEILING * 0.5, z, 3.6, CEILING, 0.4)
    box(shell, m.graphite, mid, 0.37, side * 7.77, hallLength, 0.74, 0.4)
    box(shell, m.signal, mid, 0.61, side * 7.555, hallLength, 0.088, 0.04)
    box(shell, glass, mid, 7.8, side * 7.94, hallLength, 3.25, 0.055)
    box(shell, m.steel, mid, 6.15, side * 7.83, hallLength, 0.18, 0.4)
    box(shell, m.graphite, mid, 5.67, side * 7.84, hallLength, 0.095, 0.18)
    box(shell, m.steel, mid, 8.12, side * 7.88, hallLength, 0.06, 0.11)
    box(shell, skylight, mid, 10.948, side * 2.41, hallLength, 0.04, 3.44)
    box(shell, m.steel, mid, 10.82, side * 0.79, hallLength, 0.26, 0.12)
    box(shell, m.graphite, mid, 10.76, side * 5, hallLength, 0.38, 0.31)
    box(shell, m.lamp, mid, 10.53, side * 5, hallLength, 0.09, 0.13)
    for (let i = 0; i <= hallLength / bay; i++) {
      const x = i * bay
      box(shell, pillar, x, 5.48, side * 7.65, 0.435, CEILING, 0.78)
      box(shell, roof, x, 5.24, side * 7.239, 0.12, 10.48, 0.044)
      box(shell, m.steel, x + 2.5, 7.8, side * 7.86, 0.075, 3.3, 0.12)
      box(shell, m.lamp, x - 0.025, 3.72, side * 7.19, 0.075, 3.25, 0.058)
      box(shell, m.signal, x, 1.4, side * 7.194, 0.45, 0.5, 0.045)
      box(shell, pillar, x, 9.3, side * 6.3, 0.435, 0.47, 3.6).rotation.x = side * Math.PI / 4
      const split = fans.some(station => Math.abs(x - station) < 2)
      if (split) box(shell, pillar, x, 10.62, side * 4.125, 0.435, 0.61, 4.25)
      else if (side < 0) box(shell, pillar, x, 10.62, 0, 0.435, 0.61, 12.5)
      if (side < 0) box(shell, roof, x + 2.5, 10.85, 0, 0.08, 0.105, width)
    }
  }
  thermalGrids(shell, m)
  const rotors = turbines(shell, m)
  instanceParts(shell)
  group.add(shell, rangeMarkings(), air.group)
  return {
    group,
    animate(time: number, flightTime: number) {
      air.clock.value = time
      air.plumePower.value = ventPower(flightTime)
      for (const rotor of rotors) rotor.rotation.z = time * 5.2
    },
  }
}
