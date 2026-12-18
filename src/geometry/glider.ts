import * as THREE from 'three'
import { DEG, type Airframe } from '../physics/aero'
import { drawing, randomSequence, repeat } from './studio'

type Point = [number, number, number]

function paperPrint() {
  const random = randomSequence(186)
  return drawing(1536, 1536, (c) => {
    c.fillStyle = '#fffefb'
    c.fillRect(0, 0, 1536, 1536)
    // The inner panels and the underside of a folded edge receive less skylight.
    const gutter = c.createLinearGradient(0, 636, 0, 900)
    gutter.addColorStop(0, 'rgba(90,82,74,0)')
    gutter.addColorStop(0.41, 'rgba(87,78,67,.13)')
    gutter.addColorStop(0.50, 'rgba(48,42,37,.58)')
    gutter.addColorStop(0.59, 'rgba(87,78,67,.13)')
    gutter.addColorStop(1, 'rgba(90,82,74,0)')
    c.fillStyle = gutter
    c.fillRect(0, 0, 1536, 1536)
    for (let i = 0; i < 39000; i++) {
      const x = random() * 1536
      const y = random() * 1536
      c.strokeStyle = 'rgba(108,97,79,' + random() * 0.15 + ')'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + 3 - random() * 6, y + 3 - random() * 6)
      c.stroke()
    }
    for (const side of [-1, 1]) {
      c.save()
      c.translate(0, 768)
      c.scale(1, side)
      c.transform(1, -0.23, 0, 1, 0, 0)
      c.fillStyle = '#ed5b21'
      c.fillRect(0, 563, 1100, 62)
      c.fillRect(0, 641, 1100, 11)
      c.fillStyle = '#36393a'
      c.fillRect(0, 667, 1100, 4)
      c.restore()
    }
    c.save()
    c.translate(254, 1190)
    c.rotate(-0.22)
    c.fillStyle = '#343639'
    c.font = 'bold 57px "Space Grotesk", Arial, sans-serif'
    c.fillText('A–01', 0, 0)
    c.fillRect(2, -76, 38, 6)
    c.restore()
    for (const y of [461, 1075]) {
      c.fillRect(166, y, 36, 3)
      c.fillRect(182, y - 16, 3, 35)
    }
    c.fillStyle = '#e85d26'
    c.fillRect(1250, 738, 288, 60)
  })
}

function paperGrain() {
  const random = randomSequence(271)
  const pixels = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 127 + (random() - 0.5) * 56
    pixels[i + 1] = 127 + (random() - 0.5) * 56
    pixels[i + 2] = 252
    pixels[i + 3] = 255
  }
  const map = repeat(new THREE.DataTexture(pixels, 256, 256), 5, 5)
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export function createGlider() {
  const group = new THREE.Group()
  const grain = paperGrain()
  const paper = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide, map: paperPrint(), normalMap: grain, normalScale: new THREE.Vector2(0.17, 0.17),
    roughnessMap: grain, roughness: 1.62, vertexColors: true,
  })
  const geometry = new THREE.BufferGeometry()
  const vertices = new THREE.BufferAttribute(new Float32Array(384 * 3), 3)
  const tint = new THREE.BufferAttribute(new Float32Array(384 * 3), 3)
  const uv = new THREE.BufferAttribute(new Float32Array(384 * 2), 2)
  geometry.setAttribute('position', vertices)
  geometry.setAttribute('color', tint)
  geometry.setAttribute('uv', uv)
  const folded = new THREE.Mesh(geometry, paper)
  folded.castShadow = folded.receiveShadow = true
  folded.frustumCulled = false
  group.add(folded)

  const seams = new THREE.BufferGeometry()
  const edges = new THREE.BufferAttribute(new Float32Array(192 * 3), 3)
  seams.setAttribute('position', edges)
  const creases = new THREE.LineSegments(seams, new THREE.LineBasicMaterial({
    color: 0x625b51, transparent: true, opacity: 0.29, depthWrite: false,
  }))
  creases.frustumCulled = false
  group.add(creases)
  const tips = [new THREE.Vector3(), new THREE.Vector3()]

  function fold(plane: Airframe) {
    const { length, span, tuck, trim, dihedral, stiffness } = plane
    const thickness = 0.00023 * Math.sqrt(stiffness)
    const half = span * 0.5
    paper.color.set(0xf0efe8).lerp(new THREE.Color(0xdbceb6), (stiffness - 1) * 0.37)
    let point = 0
    let edge = 0

    function vertex([x, y, z]: Point, shade: number) {
      vertices.setXYZ(point, x, y, z)
      const exposure = shade * (0.91 + 0.055 * x / length + 0.082 * Math.abs(z) / half)
      tint.setXYZ(point, exposure, exposure, exposure * 0.994)
      uv.setXY(point++, x / length + 0.44, 0.5 - z / span)
    }
    function face(a: Point, b: Point, c: Point, shade: number, d?: Point) {
      vertex(a, shade)
      vertex(b, shade)
      vertex(c, shade)
      if (d) {
        vertex(a, shade)
        vertex(c, shade)
        vertex(d, shade)
      }
    }
    function crease(a: Point, b: Point) {
      edges.setXYZ(edge++, a[0], a[1] + 0.000035, a[2])
      edges.setXYZ(edge++, b[0], b[1] + 0.000035, b[2])
    }
    function rim(a: Point, b: Point) {
      const below = ([x, y, z]: Point): Point => [x, y - thickness, z]
      face(a, below(a), below(b), 0.58, b)
    }

    for (const side of [-1, 1]) {
      const tipTrim = trim + plane.twist * side
      const nose: Point = [length * 0.56, 0.0038, 0]
      const root: Point = [-length * 0.41, 0, side * 0.007]
      const keel: Point = [-length * 0.355, -0.027, side * thickness]
      const bow: Point = [length * (0.25 - 0.18 * tuck), -0.016, side * thickness]
      const low: Point = [root[0] + 0.016, root[1], root[2]]
      face(nose, low, keel, 0.54, bow)
      face(low, root, keel, 0.54)
      crease(low, nose)
      rim(bow, keel)
      const foldAngle = dihedral + 6 * DEG / stiffness
      const inner: Point = [-length * 0.432, Math.sin(foldAngle) * half * 0.34, side * half * 0.34]
      const wrist: Point = [-length * 0.394, inner[1] + half * 0.50 * Math.sin(dihedral), side * half * 0.84]
      const outer: Point = [-length * 0.36, wrist[1] + half * 0.16 * Math.sin(dihedral + 30 * DEG + tipTrim),
        side * half * (0.84 + 0.16 * Math.cos(dihedral + 30 * DEG + tipTrim))]
      const ahead = (p: Point, x: number): Point => [length * x, p[1] + 0.001, p[2]]
      const hinge = (p: Point): Point => [p[0] + 0.016, p[1], p[2]]
      const elevator = (p: Point): Point => [p[0], p[1] + 0.016 * Math.sin(tipTrim), p[2]]
      const mid = hinge(inner)
      const high = hinge(wrist)
      const tip = ahead(wrist, -0.065)
      const fin = ahead(outer, -0.215)
      face(nose, low, mid, 0.80)
      face(nose, mid, high, 1)
      face(nose, high, tip, 0.955)
      face(tip, high, elevator(outer), 0.78, fin)
      face(low, elevator(root), elevator(inner), 0.79, mid)
      face(mid, elevator(inner), elevator(wrist), 0.88, high)
      face(high, elevator(wrist), elevator(outer), 0.78)
      if (Math.abs(tipTrim) > 0.000001) face(low, root, elevator(root), 0.51)
      crease(nose, mid)
      crease(tip, high)
      crease(low, mid)
      crease(mid, high)
      rim(elevator(root), elevator(inner))
      rim(elevator(inner), elevator(wrist))
      rim(elevator(wrist), elevator(outer))
      rim(fin, elevator(outer))
      rim(fin, tip)
      rim(tip, nose)

      // Interleaved triangular flaps tuck back along the spine as the nose gets heavier.
      const rootFold: Point = [length * (0.05 - 0.30 * tuck), 0.002, side * 0.004]
      const outerFold: Point = [length * (0.39 - 0.21 * tuck),
        0.004 + Math.sin(foldAngle) * half * (0.19 + tuck * 0.25), side * half * (0.19 + tuck * 0.25)]
      const cap: Point = [length * (0.36 - tuck * 0.13), 0.006, side * 0.001]
      face(nose, rootFold, outerFold, 0.92)
      face(nose, cap, rootFold, 0.71)
      face(nose, cap, outerFold, 0.98)
      crease(rootFold, outerFold)
      crease(outerFold, nose)
      crease(cap, outerFold)
      rim(rootFold, outerFold)
      tips[side === -1 ? 0 : 1].set(...elevator(outer))
    }
    vertices.needsUpdate = uv.needsUpdate = tint.needsUpdate = edges.needsUpdate = true
    geometry.setDrawRange(0, point)
    geometry.computeVertexNormals()
    seams.setDrawRange(0, edge)
  }

  function clearFloor(floor: number) {
    // During the slide the lowest point may be a winglet or the nose, not the keel.
    group.updateMatrix()
    const m = group.matrix.elements
    let lowest = 0
    for (let i = 0; i < geometry.drawRange.count; i++) {
      lowest = Math.min(lowest, m[1] * vertices.getX(i) + m[5] * vertices.getY(i) + m[9] * vertices.getZ(i))
    }
    group.position.y = Math.max(group.position.y, floor - lowest)
  }
  return { group, fold, tips, clearFloor }
}
