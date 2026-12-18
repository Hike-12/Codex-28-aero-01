import * as THREE from 'three'
import { LAUNCH_HEIGHT, type Airframe } from '../physics/aero'
import { box, concreteMap, cylinder, decal, drawing, flat, instanceParts, material, panel, repeat, tau, type Finishes } from './studio'
import { createRig, deckHeight } from './rig'

function etchedPlate() {
  return drawing(2400, 1360, (c) => {
    // 2,000 texels per metre across the entire 1.2 m test bed.
    c.strokeStyle = 'rgba(52,57,59,.34)'
    c.lineWidth = 2
    c.beginPath()
    for (let i = -6; i <= 6; i++) {
      c.moveTo(1200 + i * 200, 0)
      c.lineTo(1200 + i * 200, 1360)
    }
    for (let i = -3; i <= 3; i++) {
      c.moveTo(0, 680 + i * 200)
      c.lineTo(2400, 680 + i * 200)
    }
    c.stroke()
    c.fillStyle = '#505253'
    c.textAlign = 'center'
    c.font = '500 18px "JetBrains Mono", monospace'
    for (let i = -60; i <= 60; i++) {
      const x = 1200 + 20 * i
      for (const y of [128, 1172]) {
        c.fillRect(x - 1, y, 2, i % 5 ? 7 : 18)
        if (i % 10 === 0) c.fillText(String(i * 10), x, y + 44)
      }
      if (i % 5 === 0) {
        for (let j = -3; j <= 3; j++) {
          const y = 680 + j * 200
          c.fillRect(x - 8, y - 1, 16, 2)
          c.fillRect(x - 1, y - 8, 2, 16)
        }
      }
    }
    c.strokeStyle = '#df5b2a'
    c.lineWidth = 3
    c.setLineDash([20, 12])
    c.beginPath()
    c.moveTo(0, 680)
    c.lineTo(2400, 680)
    c.stroke()
    c.setLineDash([])
    c.beginPath()
    c.arc(1200, 680, 159, 0, tau)
    c.stroke()
    for (const x of [972, 1428]) {
      c.fillStyle = '#db5424'
      c.fillRect(x - 24, 677, 48, 6)
    }
  })
}

function wallScale() {
  return drawing(3072, 1024, (c) => {
    c.textAlign = 'center'
    c.font = '500 21px "JetBrains Mono", monospace'
    for (let i = -60; i <= 60; i++) {
      const x = 1536 + 25.6 * i
      c.fillStyle = i === 0 ? '#dd5926' : '#464849'
      c.fillRect(x, 573, i % 10 ? 2 : 4, i % 5 ? 9 : i % 10 ? 19 : 33)
      if (i % 10 === 0) c.fillText(String(i * 10), x, 555)
    }
    c.fillStyle = 'rgba(48,52,52,.65)'
    c.fillRect(0, 571, 3072, 2)
    c.save()
    c.translate(410, 22)
    c.textAlign = 'left'
    c.font = 'bold 174px "Space Grotesk", sans-serif'
    c.fillStyle = 'rgba(47,50,50,.40)'
    c.fillText('01', 1980, 445)
    c.font = '500 27px "JetBrains Mono", monospace'
    c.fillText('TEST SECTION', 1990, 490)
    c.strokeStyle = '#df5e2d'
    c.lineWidth = 8
    c.beginPath()
    c.moveTo(1960, 312)
    c.lineTo(1960, 489)
    c.stroke()
    c.restore()
    for (const x of [840, 935, 1030]) {
      c.strokeStyle = '#565b5b'
      c.lineWidth = 7
      c.beginPath()
      c.moveTo(x, 370)
      c.lineTo(x - 35, 405)
      c.lineTo(x, 440)
      c.stroke()
    }
  })
}

function perforations() {
  return repeat(drawing(64, 64, (c) => {
    c.fillStyle = '#767b7b'
    c.fillRect(0, 0, 64, 64)
    for (let y = 0; y < 5; y++) {
      for (let x = -1; x < 4; x++) {
        c.fillStyle = '#272b2e'
        c.beginPath()
        c.arc(x * 16 + (y % 2) * 8, y * 16, 5.8, 0, tau)
        c.fill()
      }
    }
  }), 12, 11)
}

function blastDoors(m: Finishes) {
  const carriage = new THREE.Group()
  const doors: THREE.Group[] = []
  const perforated = material(0xc7c9ca, 0.22, 0.52)
  perforated.map = perforations()
  for (const side of [-1, 1]) {
    const door = new THREE.Group()
    doors.push(door)
    carriage.add(door)
    box(door, m.graphite, 0.018, 0, side * 0.189, 0.02, 0.59, 0.379)
    box(door, perforated, 0.004, 0, side * 0.155, 0.01, 0.52, 0.285)
    box(door, m.steel, -0.006, 0, side * 0.009, 0.018, 0.59, 0.017)
    box(door, m.signal, -0.016, 0, side * 0.009, 0.002, 0.105, 0.012)
    for (const sign of [-1, 1]) {
      box(door, m.alloy, -0.005, sign * 0.213, side * 0.166, 0.018, 0.014, 0.3)
    }
    instanceParts(door)
  }

  const collar = new THREE.Group()
  carriage.add(collar)
  for (const side of [-1, 1]) {
    box(collar, m.alloy, 0, 0, side * 0.303, 0.112, 0.535, 0.051)
    box(collar, m.rubber, -0.052, 0, side * 0.277, 0.013, 0.542, 0.009)
    box(collar, m.steel, -0.063, 0, side * 0.306, 0.014, 0.558, 0.074)
    box(collar, m.lamp, -0.072, 0, side * 0.288, 0.003, 0.313, 0.008)
    box(collar, m.signal, -0.072, -0.19, side * 0.288, 0.003, 0.036, 0.008)
    box(collar, m.alloy, 0, side * 0.272, 0, 0.12, 0.028, 0.687)
    for (const high of [-1, 1]) {
      const brace = box(collar, m.alloy, -0.018, high * 0.234, side * 0.251, 0.108, 0.032, 0.105)
      brace.rotation.x = side * high * Math.PI / 4
    }
  }
  instanceParts(collar)
  carriage.position.set(0.563, deckHeight + 0.255, 0)
  return {
    carriage,
    open(progress: number) {
      collar.position.x = progress * 0.143
      for (const [index, door] of doors.entries()) door.position.z = (index * 2 - 1) * progress * 0.42
    },
  }
}

export function createChamber(m: Finishes) {
  const group = new THREE.Group()
  const chamber = new THREE.Group()
  chamber.position.y = deckHeight
  const rig = createRig(m)
  const portal = blastDoors(m)
  group.add(chamber, rig.base, portal.carriage)
  const floor = material(0xd9dad9, 0.32, 0.57)
  floor.map = repeat(concreteMap('deck'), 2, 1)
  const bed = flat(chamber, floor, 0, 0, 0, 1.2, 0.68)
  bed.receiveShadow = true
  flat(chamber, decal(etchedPlate()), 0, 0.00017, 0, 1.2, 0.68)
  const wall = material(0xe5e6e4, 0.1, 0.69)
  wall.map = repeat(concreteMap('wall'), 2, 1)
  const window = new THREE.MeshPhysicalMaterial({
    color: 0xd5e5e4, transparent: true, opacity: 0.15, roughness: 0.13, metalness: 0.17, depthWrite: false,
  })

  for (const side of [-1, 1]) {
    const z = side * 0.346
    box(chamber, m.steel, 0, 0.006, z, 1.2, 0.013, 0.023)
    box(chamber, m.graphite, 0, 0.015, z, 1.2, 0.008, 0.018)
    box(chamber, m.chrome, 0, 0.02, z, 1.2, 0.002, 0.020)
    box(chamber, m.lamp, 0, 0.023, z, 1.11, 0.0028, 0.005)
    box(chamber, m.alloy, 0, 0.032, side * 0.354, 1.2, 0.02, 0.014)
    box(chamber, m.rubber, 0, 0.040, side * 0.347, 1.2, 0.003, 0.004)
    box(chamber, m.graphite, 0, 0.464, z, 1.2, 0.028, 0.025)
    box(chamber, m.alloy, 0, 0.484, z, 1.2, 0.012, 0.03)
    box(chamber, m.lamp, 0, 0.448, z, 1.2, 0.005, 0.01)
    for (const x of [-0.52, -0.31, -0.10, 0.11, 0.32, 0.53]) {
      cylinder(chamber, m.bolt, x, 0.001, side * 0.303, 0.0034, 0.0014, true)
      cylinder(chamber, m.rubber, x, 0.0019, side * 0.303, 0.0016, 0.0008, true)
    }
  }

  box(chamber, wall, 0, 0.24, -0.413, 1.53, 0.65, 0.04)
  for (const x of [-0.44, -0.076, 0.288, 0.652]) {
    box(chamber, m.bolt, x, 0.25, -0.392, 0.0012, 0.5, 0.0012)
    for (const y of [0.082, 0.416]) {
      for (const sign of [-1, 1]) {
        cylinder(chamber, m.bolt, x + sign * 0.016, y, -0.391, 0.003, 0.002, true).rotation.x = Math.PI / 2
      }
    }
  }
  panel(chamber, window, 0, 0.246, -0.345, 1.2, 0.41)
  panel(chamber, decal(wallScale()), 0, 0.168, -0.344, 1.2, 0.4)
  for (const x of [-0.534, -0.18, 0.456]) {
    box(chamber, m.steel, x, 0.242, -0.355, 0.014, 0.451, 0.018)
    box(chamber, m.alloy, x, 0.242, -0.344, 0.012, 0.441, 0.005)
    for (const y of [0.067, 0.419]) {
      cylinder(chamber, m.bolt, x, y, -0.34, 0.0026, 0.003, true).rotation.x = Math.PI / 2
    }
  }
  // Depth along the near-side acrylic edges without tinting the camera's clear inspection window.
  for (const x of [-0.56, 0.522]) {
    box(chamber, window, x, 0.242, 0.343, 0.049, 0.409, 0.01)
    box(chamber, m.alloy, x, 0.244, 0.345, 0.012, 0.468, 0.014)
  }
  box(chamber, m.graphite, -0.617, 0.241, 0, 0.028, 0.544, 0.704)
  box(chamber, m.bolt, 0, 0.506, 0, 1.25, 0.018, 0.785)
  for (const x of [-0.4, 0, 0.4]) {
    box(chamber, m.steel, x, 0.49, 0, 0.393, 0.018, 0.7)
    box(chamber, m.lamp, x, 0.477, 0, 0.364, 0.009, 0.6)
  }
  instanceParts(chamber)
  const light = new THREE.PointLight(0xfffaf1, 0.09, 0.96, 1.62)
  light.position.set(-0.035, LAUNCH_HEIGHT + 0.32, -0.195)
  return {
    group, light,
    update(plane: Airframe, aperture: number, retract: number) {
      rig.position(plane, retract)
      portal.open(aperture)
    },
  }
}
