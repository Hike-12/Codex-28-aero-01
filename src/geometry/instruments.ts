import * as THREE from 'three'
import { LAUNCH_HEIGHT, STEP, advanceFlight, startFlight, type Airframe, type Forces } from '../physics/aero'
import { drawing, ink, orange } from './studio'

export function label(text: string, size: number, accent = false, sizeAttenuation = true) {
  const pixels = Math.round(48 * text.length + 42)
  const map = drawing(pixels, 104, (c) => {
    c.fillStyle = accent ? '#e85d26' : '#202326'
    c.fillRect(0, 0, pixels, 104)
    c.fillStyle = accent ? '#17191c' : '#faf9f4'
    c.font = 'bold 70px "JetBrains Mono", monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, pixels / 2, 55)
  })
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, sizeAttenuation }))
  tag.scale.set(size * pixels / 104, size, 1)
  tag.renderOrder = 12
  return tag
}

function vector(title: string, direction: THREE.Vector3, accent: boolean) {
  const assembly = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({ color: accent ? orange : ink, depthTest: false, depthWrite: false })
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.00062, 0.00062, 1, 10), material)
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.0032, 0.0085, 16), material)
  const caption = label(title, 1, accent, false)
  stem.renderOrder = head.renderOrder = 10
  const axis = new THREE.Vector3(0, 1, 0)
  assembly.add(stem, head)
  const end = new THREE.Vector3()
  function place(start: THREE.Vector3, length: number, angle = 0) {
    assembly.position.copy(start)
    assembly.quaternion.setFromUnitVectors(axis, direction)
    assembly.rotateOnWorldAxis(rollAxis, angle)
    stem.scale.y = length - 0.007
    stem.position.y = stem.scale.y * 0.5
    head.position.y = length - 0.004
    end.copy(axis).applyQuaternion(assembly.quaternion).multiplyScalar(length).add(start)
  }
  return { assembly, caption, end, place }
}

const rollAxis = new THREE.Vector3(0, 0, 1)

export function createInstruments() {
  const group = new THREE.Group()
  group.position.y = LAUNCH_HEIGHT
  const lift = vector('LIFT', new THREE.Vector3(0, 1, 0), true)
  const weight = vector('GRAVITY', new THREE.Vector3(0, -1, 0), false)
  const drag = vector('DRAG', new THREE.Vector3(-1, 0, 0), false)
  const thrust = vector('THRUST', new THREE.Vector3(1, 0, 0), true)
  const vectors = new THREE.Group()
  for (const arrow of [lift, weight, drag, thrust]) vectors.add(arrow.assembly, arrow.caption)
  const cg = new THREE.Mesh(new THREE.SphereGeometry(0.0027, 20, 12),
    new THREE.MeshBasicMaterial({ color: orange, depthTest: false }))
  cg.renderOrder = 11
  const cp = new THREE.Mesh(new THREE.SphereGeometry(0.0025, 20, 12),
    new THREE.MeshBasicMaterial({ color: ink, depthTest: false }))
  cp.renderOrder = 11
  const cgText = label('CG', 1, true, false)
  const cpText = label('CP', 1, false, false)
  const balance = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: ink, depthTest: false }))
  balance.renderOrder = 9
  balance.frustumCulled = false
  vectors.add(cp, cpText, cgText, balance)

  const arc = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({
    color: 0xe85d26, transparent: true, opacity: 0.76, dashSize: 0.008, gapSize: 0.005,
  }))
  const arcPoints = new THREE.BufferAttribute(new Float32Array(121 * 3), 3)
  arc.geometry.setAttribute('position', arcPoints)
  arc.frustumCulled = false
  group.add(cg, vectors, arc)
  let negative = false

  function position(plane: Airframe, forces: Forces) {
    negative = forces.lift < 0
    cg.position.set(plane.cg, 0.005, 0).applyAxisAngle(rollAxis, plane.pitch)
    cp.position.set(plane.cp, 0.005, 0).applyAxisAngle(rollAxis, plane.pitch)
    lift.place(cp.position, 0.058 + 0.036 * Math.tanh(Math.abs(forces.lift)), negative ? Math.PI : 0)
    weight.place(cg.position, 0.056 + plane.mass * 3)
    drag.place(cp.position, plane.length * 0.44 + 0.023 * Math.tanh(forces.drag * 7))
    thrust.place(cg.position, plane.length * 0.57 + plane.speed * 0.0013, plane.pitch)
  }

  // Anchor captions to the actual 3D tips while keeping their type legible at every zoom level.
  function annotate(camera: THREE.PerspectiveCamera, width: number, height: number) {
    camera.updateMatrixWorld()
    const pixels = width < 360 ? 14 : width < 760 ? 16 : 20
    const scale = 2 * pixels / (height * camera.projectionMatrix.elements[5])
    function tag(sprite: THREE.Sprite, p: THREE.Vector3, x: number, y: number) {
      sprite.scale.set(scale * sprite.scale.x / sprite.scale.y, scale, 1)
      const screen = sprite.position.copy(p).add(group.position).project(camera)
      screen.x += 2 * x / width
      screen.y += 2 * y / height
      screen.unproject(camera).sub(group.position)
    }
    const gap = pixels * 0.92
    tag(lift.caption, lift.end, negative ? -2 * pixels : 0, negative ? -gap : gap)
    tag(weight.caption, weight.end, negative ? 1.8 * pixels : 0, -gap)
    tag(drag.caption, drag.end, -1.6 * pixels, -3)
    tag(thrust.caption, thrust.end, 2 * pixels, 4)
    const shift = pixels * (width < 360 ? 1.2 : 1.6) * (negative ? 1 : -1)
    tag(cgText, cg.position, 1.4 * pixels, shift)
    tag(cpText, cp.position, -1.4 * pixels, shift)
    balance.geometry.setFromPoints([cpText.position, cp.position, cg.position, cgText.position])
  }

  function predict(plane: Airframe) {
    // A reduced-scale profile of the first part of the actual, fixed-step trajectory.
    let sample = startFlight(plane)
    let count = 0
    const stride = Math.round(1 / STEP / 24)
    while (count < arcPoints.count) {
      arcPoints.setXYZ(count++, -0.275 + sample.position.x * 0.015, -0.096 + (sample.position.y - LAUNCH_HEIGHT) * 0.015, -0.238)
      if (sample.landed || sample.position.x > 52) break
      for (let i = 0; i < stride; i++) sample = advanceFlight(sample, plane)
    }
    arcPoints.needsUpdate = true
    arc.geometry.setDrawRange(0, count)
    arc.computeLineDistances()
  }
  return { group, vectors, position, predict, annotate }
}
