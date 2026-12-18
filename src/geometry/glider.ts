import * as THREE from 'three'

type Point = [number, number, number]
type Panel = { flat: Point[]; folded: Point[]; material: THREE.MeshStandardMaterial }

export function createGlider() {
  const group = new THREE.Group()
  const light = paper(0xf2eee1)
  const shadow = paper(0xd7d0be)
  const keel = paper(0xa9a391)
  const crease = new THREE.LineBasicMaterial({ color: 0x817c6d, transparent: true, opacity: 0.5 })
  const panels: Panel[] = []

  for (const side of [-1, 1]) {
    const mirror = (points: Point[]): Point[] => points.map(([x, y, z]) => [x, y, z * side])
    const flatNose: Point = [0.69, 0, 0]
    const flatTail: Point = [-0.64, 0, 0]
    const flatFront: Point = [0.69, 0, 0.46]
    const flatBack: Point = [-0.64, 0, 0.46]
    const nose: Point = [0.69, 0.01, 0]
    const root: Point = [-0.63, -0.012, 0.045]
    const tip: Point = [-0.54, 0, 0.68]
    const trailing: Point = [-0.73, 0, 0.54]
    const tuck: Point = [0.05, 0.008, 0.24]
    panels.push(
      { flat: mirror([flatNose, flatFront, flatBack]), folded: mirror([nose, tip, trailing]), material: side === 1 ? light : shadow },
      { flat: mirror([flatNose, flatBack, flatTail]), folded: mirror([nose, trailing, root]), material: light },
      { flat: mirror([[0.38, 0, 0], [0.68, 0, 0.2], [0.69, 0, 0]]), folded: mirror([root, tuck, [0.69, 0.019, 0]]), material: shadow },
      { flat: mirror([[0.4, 0, 0.001], [-0.64, 0, 0.001], [-0.64, 0, 0.08]]), folded: mirror([nose, root, [-0.58, -0.16, 0.006]]), material: keel },
    )
  }

  const surfaces = panels.map((panel) => {
    const geometry = new THREE.BufferGeometry()
    const vertices = new THREE.BufferAttribute(new Float32Array(9), 3)
    geometry.setAttribute('position', vertices)
    const mesh = new THREE.Mesh(geometry, panel.material)
    mesh.castShadow = true
    mesh.frustumCulled = false
    group.add(mesh)
    const edges = new THREE.BufferGeometry()
    const outline = new THREE.BufferAttribute(new Float32Array(9), 3)
    edges.setAttribute('position', outline)
    const line = new THREE.LineLoop(edges, crease)
    line.frustumCulled = false
    group.add(line)
    return { ...panel, geometry, vertices, outline }
  })

  function fold(amount: number, dihedral: number) {
    const sweep = Math.sin(amount * Math.PI) * 0.68
    const wingSlope = Math.tan(dihedral * Math.PI / 180)
    for (const { flat, folded, geometry, vertices, outline } of surfaces) {
      for (let i = 0; i < 3; i++) {
        const a = flat[i]
        const b = folded[i]
        const x = THREE.MathUtils.lerp(a[0], b[0], amount)
        const z = THREE.MathUtils.lerp(a[2], b[2], amount)
        const y = THREE.MathUtils.lerp(a[1], b[1] + Math.abs(b[2]) * wingSlope, amount) + Math.abs(z) * sweep
        vertices.setXYZ(i, x, y, z)
        outline.setXYZ(i, x, y + 0.0015, z)
      }
      vertices.needsUpdate = true
      outline.needsUpdate = true
      geometry.computeVertexNormals()
    }
  }

  return { group, fold }
}

function paper(color: number) {
  return new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.93 })
}
