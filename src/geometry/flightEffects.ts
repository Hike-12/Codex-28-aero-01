import * as THREE from 'three'
import type { RecordFlight } from '../physics/record'
import type { Flight, Vector } from '../physics/aero'
import { label } from './instruments'
import { surfaceHeight } from './hallSurfaces'
import { box, decal, flat, orange, randomSequence, type Finishes } from './studio'

function wingTrail() {
  const count = 64
  const positions = new THREE.BufferAttribute(new Float32Array(count * 6), 3)
  const geometry = new THREE.BufferGeometry()
  const directions = new THREE.BufferAttribute(new Float32Array(count * 6), 3)
  const edge = new Float32Array(count * 2)
  const indices: number[] = []
  for (let i = 0; i < count; i++) {
    const a = 2 * i
    const fade = (1 - i / count) ** 1.6
    edge[a] = -fade
    edge[a + 1] = fade
    if (i) indices.push(a - 2, a - 1, a, a, a - 1, a + 1)
  }
  geometry.setAttribute('position', positions)
  geometry.setAttribute('direction', directions)
  geometry.setAttribute('edge', new THREE.BufferAttribute(edge, 1))
  geometry.setIndex(indices)
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
    uniforms: { opacity: { value: 1 } },
    vertexShader: `
      attribute float edge;
      attribute vec3 direction;
      varying float vAlpha;
      void main() {
        vAlpha = abs(edge);
        vec4 center = viewMatrix * vec4(position,1.);
        vec3 tangent = mat3(viewMatrix) * direction;
        vec2 axis = tangent.xy * center.z - center.xy * tangent.z;
        float radius = clamp(-center.z * .0018, .00024, .00135);
        center.xy += normalize(vec2(axis.y,-axis.x) + vec2(0.000001)) * sign(edge) * radius;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      varying float vAlpha;
      uniform float opacity;
      void main() { gl_FragColor = vec4(.99,.99,1., vAlpha * opacity * .72); }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  let history = 0
  const tip = new THREE.Vector3()
  const delta = new THREE.Vector3()
  return {
    mesh,
    reset() {
      history = 0
      geometry.setDrawRange(0, 0)
    },
    update(body: THREE.Group, localTip: THREE.Vector3, opacity: number) {
      tip.copy(localTip).applyMatrix4(body.matrixWorld)
      delta.fromBufferAttribute(positions, 0).sub(tip)
      positions.array.copyWithin(6, 0, positions.array.length - 6)
      directions.array.copyWithin(6, 0, directions.array.length - 6)
      for (let i = 0; i < 2; i++) {
        positions.setXYZ(i, tip.x, tip.y, tip.z)
        directions.setXYZ(i, delta.x, delta.y, delta.z)
        if (history === 1) directions.setXYZ(i + 2, delta.x, delta.y, delta.z)
      }
      positions.needsUpdate = directions.needsUpdate = true
      material.uniforms.opacity.value = opacity
      history = Math.min(history + 1, count)
      geometry.setDrawRange(0, (history - 1) * 6)
    },
  }
}

function landingDust() {
  const random = randomSequence(83)
  const ends: Vector[] = []
  const geom = new THREE.BufferGeometry()
  const coords = new THREE.BufferAttribute(new Float32Array(72 * 3), 3)
  geom.setAttribute('position', coords)
  for (let i = 0; i < coords.count; i++) {
    ends.push({ x: random() * 0.44 - 0.17, y: random() ** 2 * 0.12, z: random() * 0.38 - 0.19 })
  }
  const surface = new THREE.PointsMaterial({ size: 0.006, color: 0xf7f1df, transparent: true, depthWrite: false })
  const dust = new THREE.Points(geom, surface)
  dust.frustumCulled = false
  return {
    dust,
    animate(position: Vector, time: number) {
      dust.visible = time > 0 && time < 0.69
      if (!dust.visible) return
      dust.position.set(position.x, 0.007, position.z)
      surface.opacity = 0.79 * (1 - time / 0.69)
      for (const [i, end] of ends.entries()) coords.setXYZ(i, end.x * time, end.y * Math.sin(time * 4.5), end.z * time)
      coords.needsUpdate = true
    },
  }
}

export function createEffects(m: Finishes) {
  const group = new THREE.Group()
  const trails = [wingTrail(), wingTrail()]
  const landing = landingDust()
  const shadow = flat(group, decal(m.shadow), 0, 0, 0, 1, 1)
  group.add(landing.dust, ...trails.map((trail) => trail.mesh))
  const best = new THREE.Group()
  const gate = new THREE.Group()
  best.add(gate)
  const post = new THREE.MeshBasicMaterial({ color: orange, transparent: true, opacity: 0.98 })
  const halo = new THREE.MeshBasicMaterial({ color: orange, transparent: true, opacity: 0.13, depthWrite: false })
  for (const side of [-1, 1]) {
    box(gate, post, 0, 4.5, side * 2.91, 0.028, 9, 0.028)
    box(gate, halo, 0, 4.5, side * 2.91, 0.096, 9, 0.096)
  }
  box(gate, post, 0, 0.028, 0, 0.08, 0.012, 5.85)
  const flag = label('PERSONAL BEST', 0.29, true)
  flag.position.set(0, 6.75, -2.91)
  const flagScale = flag.scale.clone()
  flag.material.depthTest = true
  gate.add(flag)
  const ghost = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({
    color: orange, transparent: true, opacity: 0.6, dashSize: 0.16, gapSize: 0.075, depthWrite: false,
  }))
  best.add(ghost)
  group.add(best)

  return {
    group,
    prepare(record: RecordFlight | null) {
      best.visible = !!record
      if (record) {
        gate.position.x = record.distance
        ghost.geometry.dispose()
        ghost.geometry = new THREE.BufferGeometry().setFromPoints(record.path.map((p) => new THREE.Vector3(p.x, p.y, p.z)))
        ghost.computeLineDistances()
      }
      for (const trail of trails) trail.reset()
      landing.dust.visible = false
    },
    animate(plane: THREE.Group, tips: THREE.Vector3[], flight: Flight, timeSinceImpact: number) {
      const p = plane.position
      const h = p.y
      if (best.visible) {
        const toGate = gate.position.x - p.x
        flag.scale.copy(flagScale).multiplyScalar(THREE.MathUtils.clamp(toGate / 13, 0.6, 3.5))
        flag.position.y = THREE.MathUtils.clamp(h + toGate * 0.09, 1.1, 8.4)
      }
      shadow.position.x = p.x
      shadow.position.y = surfaceHeight(p.x, p.z) + 0.0015
      shadow.position.z = p.z
      shadow.rotation.order = 'YXZ'
      shadow.rotation.y = -flight.yaw
      shadow.scale.set(0.37 + h * 0.18, 0.31 + h * 0.17, 1)
      shadow.material.opacity = 0.77 / (1 + h * 0.64)
      plane.updateMatrixWorld()
      if (timeSinceImpact <= 0.6) {
        for (let i = 0; i < 2; i++) trails[i].update(plane, tips[i], Math.max(0, 1 - timeSinceImpact / 0.55))
      }
      landing.animate(flight.position, timeSinceImpact)
    },
  }
}
