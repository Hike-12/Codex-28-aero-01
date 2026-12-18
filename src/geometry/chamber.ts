import * as THREE from 'three'

export function createChamber() {
  const group = new THREE.Group()
  const graphite = metal(0x272a2d)
  const panel = metal(0x34383b)
  const trim = metal(0x515656)
  const shadow = metal(0x181b1d)
  const marker = new THREE.MeshBasicMaterial({ color: 0xc45c36 })
  const rule = new THREE.MeshBasicMaterial({ color: 0x626969 })

  function box(x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material = graphite) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    group.add(mesh)
    return mesh
  }

  box(53, -0.09, 0, 116, 0.18, 6.4, graphite).receiveShadow = true
  box(53, -0.07, -2.3, 116, 0.14, 0.07, trim)
  box(53, -0.069, 2.33, 116, 0.144, 0.025, trim)

  for (let x = -4; x <= 42; x += 1) {
    box(x, 0.003, 0, 0.009, 0.005, 4.6, panel)
    box(x, 0.007, 2.18, 0.018, 0.006, x % 5 === 0 ? 0.19 : 0.07, rule)
    box(x, 0.008, -1.85, 0.37, 0.006, 0.018, rule)
  }
  for (let z = -2; z <= 2; z += 0.5) box(19, 0.005, z, 46, 0.005, 0.009, panel)

  for (let x = -4; x < 43; x += 2.4) {
    box(x, 1.45, -2.63, 2.37, 2.90, 0.14, panel)
    box(x, 0.34, -2.53, 2.25, 0.45, 0.05, graphite)
    box(x, 2.55, -2.52, 2.25, 0.41, 0.07, graphite)
    box(x - 1.18, 1.46, -2.49, 0.06, 2.92, 0.12, trim)
    box(x, 0.66, -2.49, 2.25, 0.018, 0.02, trim)
    box(x, 2.19, -2.49, 2.25, 0.018, 0.02, trim)
    const rib = box(x - 1.18, 2.92, -0.06, 0.07, 0.055, 5.0, graphite)
    rib.receiveShadow = true
  }
  box(19, 0.16, -2.47, 46, 0.08, 0.12, shadow)
  box(19, 2.80, -2.44, 46, 0.13, 0.16, shadow)

  box(0, 0.009, 0, 0.035, 0.01, 3.2, marker)
  for (const z of [-1.1, 1.1]) {
    box(-0.2, 0.014, z, 0.38, 0.018, 0.055, marker)
    box(0.2, 0.014, z, 0.38, 0.018, 0.055, marker)
  }

  box(3.8, 0.011, 0, 1.35, 0.016, 1.13, shadow)
  for (let i = 0; i < 9; i++) box(3.2 + i * 0.15, 0.022, 0, 0.035, 0.025, 1.06, trim)

  const rotor = new THREE.Group()
  group.add(rotor)
  rotor.position.set(-2.37, 1.43, -2.47)
  const casing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.68, 48), new THREE.MeshStandardMaterial({
    color: 0x696e6e, side: THREE.DoubleSide, roughness: 0.65,
  }))
  casing.position.copy(rotor.position)
  casing.position.z -= 0.025
  group.add(casing)
  const backing = new THREE.Mesh(new THREE.CircleGeometry(0.57, 48), shadow)
  backing.position.copy(casing.position)
  backing.position.z -= 0.025
  group.add(backing)
  const hub = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), trim)
  rotor.add(hub)
  for (let i = 0; i < 7; i++) {
    const bladeShape = new THREE.Shape()
    bladeShape.moveTo(0.08, 0)
    bladeShape.quadraticCurveTo(0.33, 0.22, 0.52, 0.16)
    bladeShape.quadraticCurveTo(0.50, -0.04, 0.13, -0.06)
    const blade = new THREE.Mesh(new THREE.ShapeGeometry(bladeShape), trim)
    blade.rotation.z = i * Math.PI * 2 / 7
    rotor.add(blade)
  }

  return { group, rotor }
}

function metal(color: number) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.84, metalness: 0.22 })
}
