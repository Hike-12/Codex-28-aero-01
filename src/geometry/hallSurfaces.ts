import * as THREE from 'three'
import { vents } from '../physics/aero'
import { concreteMap, drawing, material, repeat } from './studio'

export const bay = 5
export const hallLength = 200

export function surfaceHeight(x: number, z: number) {
  return Math.abs(z) < 1.96 && vents.some(station => Math.abs(x - station) < 1.03) ? 0.02 : 0
}

export function runway() {
  const concrete = concreteMap()
  const map = drawing(1024, 2048, (c) => {
    const shade = c.createLinearGradient(0, 0, 0, 2048)
    shade.addColorStop(0, '#444647')
    shade.addColorStop(0.13, '#9c9e9c')
    shade.addColorStop(0.48, '#c2c3bf')
    shade.addColorStop(0.87, '#9a9c9b')
    shade.addColorStop(1, '#424341')
    c.fillStyle = shade
    c.fillRect(0, 0, 1024, 2048)

    for (let i = 0; i < 9; i++) {
      c.fillStyle = 'rgba(39,39,38,.46)'
      c.fillRect(0, 256 * i, 1024, 1.8)
    }
    for (const x of [0, 512]) {
      c.fillStyle = 'rgba(42,42,41,.55)'
      c.fillRect(x, 0, 2, 2048)
    }
    for (const sign of [-1, 1]) {
      c.fillStyle = '#575854'
      c.fillRect(0, 1024 + sign * 371, 1024, 5)
      c.fillRect(0, 1024 + sign * 630, 1024, 28)
      c.fillStyle = '#eeeee7'
      c.fillRect(0, 1024 + sign * 353, 1024, 6)
      for (let j = 0; j < 10; j++) {
        c.fillRect(102.4 * j, 1024 + sign * 312, 3, sign * (j % 2 === 0 ? 44 : 19))
      }
      c.fillStyle = '#e85d26'
      c.fillRect(0, 1024 + sign * 611, 1024, 6)
      c.fillRect(0, 1024 + sign * 346, 12, -sign * 130)
    }
    c.fillStyle = '#f4f4ed'
    c.fillRect(0, 1018, 298, 12)
    c.fillRect(512, 1018, 298, 12)

    // Soft, skewed pools cast through skylight louvres.
    c.save()
    c.transform(1, 0, 0.23, 1, -220, 0)
    for (let i = -1; i <= 1; i++) {
      const x = i * 1024
      const light = c.createLinearGradient(x + 38, 0, x + 865, 0)
      light.addColorStop(0, 'rgba(253,251,235,0)')
      light.addColorStop(0.05, 'rgba(253,251,235,0.43)')
      light.addColorStop(0.45, 'rgba(253,251,235,0.39)')
      light.addColorStop(0.48, 'rgba(253,251,235,0.12)')
      light.addColorStop(0.55, 'rgba(253,251,235,0.40)')
      light.addColorStop(0.93, 'rgba(253,251,235,0.31)')
      light.addColorStop(1, 'rgba(253,251,235,0)')
      c.fillStyle = light
      c.fillRect(x + 38, 0, 830, 2048)
    }
    c.restore()
    c.globalCompositeOperation = 'multiply'
    for (let tile = 0; tile < 3; tile++) {
      c.drawImage(concrete.image as HTMLCanvasElement, 0, 683 * tile, 1024, 683)
    }
  })
  const slab = material(0xffffff, 0.09, 0.78)
  slab.map = repeat(map, hallLength / bay, 1)
  slab.bumpMap = repeat(concrete, hallLength / 1.8, 9)
  slab.bumpScale = 0.007
  return slab
}

export function rangeMarkings() {
  const geometry = new THREE.BufferGeometry()
  const position: number[] = []
  const uvs: number[] = []
  const texture = drawing(1024, 2048, (c) => {
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (let i = 0; i <= hallLength / 5; i++) {
      const x = (i % 4) * 256
      const y = Math.floor(i / 4) * 180
      c.fillStyle = '#343637'
      c.font = 'bold 84px "JetBrains Mono", monospace'
      c.fillText(String(i * 5).padStart(3, '0'), x + 110, y + 90)
      c.font = 'bold 34px "JetBrains Mono", monospace'
      c.fillText('M', x + 209, y + 109)
      c.fillStyle = i % 2 ? '#745849' : '#df5823'
      c.fillRect(x + 30, y + 26, 194, 7)
      const u = x / 1024
      const v = 1 - y / 2048
      const ex = u + 0.25
      const ey = v - 180 / 2048
      const meter = i * 5
      for (const side of [-1, 1]) {
        const a = side * 1.59 - 0.655
        const b = side * 1.59 + 0.655
        const end = meter - 1.24
        position.push(meter, 0.008, a, end, 0.008, a, end, 0.008, b,
          meter, 0.008, a, end, 0.008, b, meter, 0.008, b)
        uvs.push(u, v, u, ey, ex, ey, u, v, ex, ey, ex, v)
      }
    }
  })
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }))
}

export function concreteWall() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.89 })
  material.map = repeat(drawing(1024, 1536, (c) => {
    c.drawImage(concreteMap().image as HTMLCanvasElement, 0, 0, 1024, 1536)
    const shade = c.createLinearGradient(0, 0, 1024, 0)
    shade.addColorStop(0, 'rgba(37,39,39,.42)')
    shade.addColorStop(0.15, 'rgba(37,39,39,.06)')
    shade.addColorStop(0.7, 'rgba(37,39,39,.11)')
    shade.addColorStop(1, 'rgba(37,39,39,.5)')
    c.fillStyle = shade
    c.fillRect(0, 0, 1024, 1536)
    c.fillStyle = '#737670'
    for (let x = 0; x <= 1024; x += 512) {
      c.fillRect(x - 1, 0, 3, 1536)
      for (let y = 0; y <= 1536; y += 384) {
        c.fillRect(0, y, 1024, 1)
        for (const dx of [-60, 60]) {
          for (const dy of [-60, 60]) {
            c.beginPath()
            c.arc(x + dx, y + dy, 5, 0, 2 * Math.PI)
            c.fill()
          }
        }
      }
    }
  }), hallLength / bay, 1)
  return material
}
