import * as THREE from 'three'

export const orange = 0xe85d26
export const ink = 0x17191c
export const tau = 2 * Math.PI

export function randomSequence(seed: number) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}

export function drawing(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function repeat(texture: THREE.Texture, x = 1, y = 1) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(x, y)
  return texture
}

export function studioLights() {
  // A linear HDR light probe keeps the strip reflections distinct from the ambient fill.
  const data = new Uint16Array(512 * 256 * 4)
  const strips = [26, 98, 185, 266, 295, 382, 448]
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 512; x++) {
      const i = (y * 512 + x) * 4
      const panel = y > 172 && y < 212 && x % 128 > 38 && x % 128 < 112
      const strip = y > 88 && y < 163 && strips.some((u) => Math.abs(x - u) < 5)
      let power = y > 148 ? 0.44 : 0.16
      if (y >= 103 && y < 145) power = 0.028
      if (panel) power = 3
      if (strip) power = 7.4
      data[i] = THREE.DataUtils.toHalfFloat(power)
      data[i + 1] = THREE.DataUtils.toHalfFloat(power * 1.01)
      data[i + 2] = THREE.DataUtils.toHalfFloat(power * 1.035)
      data[i + 3] = THREE.DataUtils.toHalfFloat(1)
    }
  }
  const texture = new THREE.DataTexture(data, 512, 256, THREE.RGBAFormat, THREE.HalfFloatType)
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  texture.mapping = THREE.EquirectangularReflectionMapping
  return texture
}

function concreteGrain() {
  const random = randomSequence(47)
  return drawing(768, 768, (c) => {
    c.fillStyle = '#deddd7'
    c.fillRect(0, 0, 768, 768)
    for (let i = 0; i < 340; i++) {
      c.fillStyle = random() > 0.5 ? 'rgba(255,255,255,.038)' : 'rgba(83,85,81,.018)'
      c.beginPath()
      c.arc(768 * random(), 768 * random(), 4 + random() * 62, 0, tau)
      c.fill()
    }
    const pixels = c.getImageData(0, 0, 768, 768)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const grain = (random() + random() - 1) * 12
      for (let j = 0; j < 3; j++) pixels.data[i + j] += grain
    }
    c.putImageData(pixels, 0, 0)
    for (let i = 0; i < 2250; i++) {
      c.fillStyle = 'rgba(46,43,37,' + random() * 0.16 + ')'
      c.beginPath()
      c.arc(768 * random(), 768 * random(), 0.24 + random() ** 4 * 1.3, 0, tau)
      c.fill()
    }
  }).image as HTMLCanvasElement
}

let grain: HTMLCanvasElement | undefined

export function concreteMap(surface?: 'wall' | 'deck') {
  const base = grain ??= concreteGrain()
  return repeat(drawing(768, 768, (c) => {
    c.drawImage(base, 0, 0)
    if (!surface) return
    const light = c.createLinearGradient(0, 0, 0, 768)
    if (surface === 'wall') {
      light.addColorStop(0, '#545858')
      light.addColorStop(0.2, '#fbfcf8')
      light.addColorStop(0.47, '#e3e1dd')
      light.addColorStop(0.75, '#9a9fa1')
      light.addColorStop(0.844, '#575e61')
      light.addColorStop(0.9, '#cdd2ce')
      light.addColorStop(1, '#4d5153')
    } else {
      light.addColorStop(0, '#676c6f')
      light.addColorStop(0.1, '#b2b7b8')
      light.addColorStop(0.25, '#f6f5f1')
      light.addColorStop(0.61, '#ffffff')
      light.addColorStop(0.94, '#c2c5c4')
      light.addColorStop(1, '#858989')
    }
    c.globalCompositeOperation = 'multiply'
    c.fillStyle = light
    c.fillRect(0, 0, 768, 768)
  }))
}

export function material(color: number, metalness = 0, roughness = 0.7) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness })
}

export function decal(texture: THREE.Texture, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    map: texture, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  })
}

export function contactShadow() {
  return drawing(128, 128, (c) => {
    const blur = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    blur.addColorStop(0, 'rgba(17,19,22,.88)')
    blur.addColorStop(0.42, 'rgba(17,19,22,.52)')
    blur.addColorStop(0.76, 'rgba(17,19,22,.12)')
    blur.addColorStop(1, 'rgba(17,19,22,0)')
    c.fillStyle = blur
    c.fillRect(0, 0, 128, 128)
  })
}

export function finishes() {
  const random = randomSequence(9)
  const brush = repeat(drawing(256, 256, (c) => {
    for (let y = 0; y < 256; y++) {
      const gray = 218 + Math.floor(random() * 36)
      c.fillStyle = 'rgb(' + gray + ',' + gray + ',' + gray + ')'
      c.fillRect(0, y, 256, 1)
      for (let i = 0; i < 5; i++) {
        c.fillStyle = 'rgba(255,255,255,.22)'
        c.fillRect(random() * 256, y, random() * 100, 1)
      }
    }
  }))
  const alloy = material(0xd7d7d4, 0.77, 0.27)
  alloy.map = brush
  return {
    alloy, chrome: material(0xebebec, 0.96, 0.16), steel: material(0x8e9294, 0.74, 0.28),
    graphite: material(0x292c2e, 0.53, 0.39),
    rubber: material(ink, 0.05, 0.74), signal: material(orange, 0.12, 0.45),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfffefa }),
    recess: new THREE.MeshBasicMaterial({ color: 0x161819 }),
    bolt: material(0x505258, 0.65, 0.4),
    shadow: contactShadow(),
  }
}
export type Finishes = ReturnType<typeof finishes>

const boxShape = new THREE.BoxGeometry()
const panelShape = new THREE.PlaneGeometry()
const lathe = new THREE.CylinderGeometry(1, 1, 1, 64)
const smallLathe = new THREE.CylinderGeometry(1, 1, 1, 12)

function part(parent: THREE.Object3D, shape: THREE.BufferGeometry, m: THREE.Material,
  x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  const object = new THREE.Mesh(shape, m)
  object.scale.set(sx, sy, sz)
  object.position.set(x, y, z)
  parent.add(object)
  return object
}

export function box(parent: THREE.Object3D, m: THREE.Material,
  x: number, y: number, z: number, width: number, height: number, depth: number) {
  return part(parent, boxShape, m, x, y, z, width, height, depth)
}

export function panel(parent: THREE.Object3D, m: THREE.Material,
  x: number, y: number, z: number, width: number, height: number) {
  return part(parent, panelShape, m, x, y, z, width, height, 1)
}

export function flat(parent: THREE.Object3D, m: THREE.Material,
  x: number, y: number, z: number, width: number, depth: number) {
  const object = panel(parent, m, x, y, z, width, depth)
  object.rotation.x = -Math.PI / 2
  return object
}

export function cylinder(parent: THREE.Object3D, m: THREE.Material,
  x: number, y: number, z: number, radius: number, height: number, small = false) {
  return part(parent, small ? smallLathe : lathe, m, x, y, z, radius, height, radius)
}

// Batch repeated hardware once, keeping the separate moving subassemblies intact.
export function instanceParts(parent: THREE.Group) {
  const groups = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]>()
  for (const child of parent.children) {
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh || child.material.transparent) continue
    const key = child.geometry.id + '/' + child.material.id
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(child)
  }
  for (const parts of groups.values()) {
    if (parts.length < 2) continue
    const batch = new THREE.InstancedMesh(parts[0].geometry, parts[0].material, parts.length)
    for (const [index, mesh] of parts.entries()) {
      mesh.updateMatrix()
      batch.setMatrixAt(index, mesh.matrix)
      parent.remove(mesh)
    }
    parent.add(batch)
  }
}
