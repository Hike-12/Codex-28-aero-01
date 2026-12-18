import * as THREE from 'three'
import { LAUNCH_HEIGHT, type Airframe, type Forces } from '../physics/aero'
import { orange } from '../geometry/studio'

const rows = 36
const divisions = 224
const points = divisions + 1
const count = rows * points * 2

export function createStreamlines() {
  const geometry = new THREE.BufferGeometry()
  const vertices = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  const tangent = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  const ribbon = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  const pressure = new THREE.BufferAttribute(new Float32Array(count), 1)
  geometry.setAttribute('position', vertices)
  geometry.setAttribute('along', tangent)
  geometry.setAttribute('ribbon', ribbon)
  geometry.setAttribute('pressure', pressure)
  const indices: number[] = []
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i <= divisions; i++) {
      const a = 2 * (row * points + i)
      ribbon.setXYZ(a, i / divisions, -1, row)
      ribbon.setXYZ(a + 1, i / divisions, 1, row)
      if (i < divisions) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  geometry.setIndex(indices)
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: {
      advect: { value: 0 }, opacity: { value: 1 }, cool: { value: new THREE.Color(0xd8e2ea) },
      hot: { value: new THREE.Color(orange) },
    },
    vertexShader: `
      attribute vec3 along;
      attribute vec3 ribbon;
      attribute float pressure;
      varying vec3 vRibbon;
      varying float vHeat;
      void main() {
        vec4 center = modelViewMatrix * vec4(position, 1.0);
        vec3 tangent = mat3(modelViewMatrix) * along;
        vec2 direction = normalize(tangent.xy * center.z - center.xy * tangent.z + vec2(0.000001));
        center.xy += vec2(-direction.y, direction.x) * ribbon.y * (0.00104 + pressure * 0.00052);
        vRibbon = ribbon;
        vHeat = pressure;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      uniform float advect;
      uniform float opacity;
      uniform vec3 cool;
      uniform vec3 hot;
      varying vec3 vRibbon;
      varying float vHeat;
      void main() {
        float s = vRibbon.x;
        float phase = fract(2.8 * s - advect + vRibbon.z * 0.618);
        float pulse = smoothstep(0.0, 0.60, phase) * (1.0 - smoothstep(0.60, 0.68, phase));
        float edge = 1.0 - smoothstep(0.02, 0.98, abs(vRibbon.y));
        float fade = smoothstep(0.04, 0.26, s) * (1.0 - smoothstep(0.80, 0.99, s));
        float a = (0.18 + 0.57 * pulse + 0.15 * vHeat) * edge * fade * opacity;
        vec3 stream = mix(cool, hot, smoothstep(0.13, 0.73, vHeat));
        gl_FragColor = vec4(stream, a);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.y = LAUNCH_HEIGHT
  mesh.frustumCulled = false
  mesh.renderOrder = 3

  function shape(plane: Airframe, forces: Forces) {
    const { length, span, dihedral, pitch, trim } = plane
    const loading = forces.lift / (0.3 * forces.airspeed ** 2 * plane.area)
    const load = Math.min(1.4, Math.abs(loading))
    const circulation = Math.tanh(5 * loading)
    const stall = THREE.MathUtils.smoothstep(forces.risk, 0.65, 1.2)
    const wake = Math.min(1.3, load * 0.78 + stall * 0.8 + Math.abs(trim))
    const half = span * 0.5
    const angleSlope = Math.tan(pitch)
    const trailing = -length * 0.39
    for (let row = 0; row < rows; row++) {
      const offset = (row % 9 - 4) * 0.244
      const height = [-0.059, -0.018, 0.020, 0.056][Math.floor(row / 9)]
      const tip = Math.exp(-(((Math.abs(offset) - 0.94) / 0.28) ** 2))
      const side = Math.sign(height)
      const spin = Math.sign(offset) * circulation
      const start = 2 * row * points
      const nose = length * (0.56 - 0.73 * Math.abs(offset))
      const wing = Math.abs(offset) * half * Math.sin(dihedral)
      const core = Math.exp(-Math.abs(height) * 12)
      for (let i = 0; i <= divisions; i++) {
        const x = 0.56 - 1.12 * i / divisions
        const behind = Math.max(0, -x - 0.32 * length)
        const influence = Math.exp(-(((x - nose * 0.18) / (length * 0.64)) ** 2))
        const entry = Math.exp(-(((x - nose) / 0.08) ** 2))
        const angle = behind * (43 + stall * 24) + row * 0.58
        const vortex = tip * wake * 0.014 * THREE.MathUtils.smoothstep(behind, 0, 0.078) * Math.exp(-4.5 * behind)
        const wash = circulation * (0.012 + load * 0.012) * THREE.MathUtils.smoothstep(behind, 0, 0.175)
        const bend = 0.025
        const leading = (x + nose - Math.hypot(x - nose, bend)) * 0.5
        const slope = (leading + trailing + Math.hypot(leading - trailing, bend)) * 0.5 * angleSlope
        const deflection = influence * (wing + slope + side * (0.010 + 0.011 * load) * core)
        const y = height + deflection + Math.cos(angle) * vortex - wash * (1 - tip)
        const z = offset * (0.038 + half * 0.79) + spin * Math.sin(angle) * vortex + entry * offset * 0.008
        const heat = Math.min(1, (0.43 + stall * 0.7 + load * 0.42) * entry * core
          + wake * tip * Math.exp(-behind * 5) * THREE.MathUtils.smoothstep(behind, 0, 0.065)
          + stall * influence * 0.42)
        const a = start + 2 * i
        vertices.setXYZ(a, x, y, z)
        vertices.setXYZ(a + 1, x, y, z)
        pressure.setX(a, heat)
        pressure.setX(a + 1, heat)
      }
      for (let i = 0; i <= divisions; i++) {
        const a = start + 2 * i
        const prev = i === 0 ? a : a - 2
        const next = i === divisions ? a : a + 2
        const x = vertices.getX(next) - vertices.getX(prev)
        const y = vertices.getY(next) - vertices.getY(prev)
        const z = vertices.getZ(next) - vertices.getZ(prev)
        tangent.setXYZ(a, x, y, z)
        tangent.setXYZ(a + 1, x, y, z)
      }
    }
    vertices.needsUpdate = tangent.needsUpdate = pressure.needsUpdate = true
  }
  return {
    mesh, shape,
    animate(dt: number, speed: number, opacity: number) {
      material.uniforms.advect.value += dt * (0.27 + speed * 0.059)
      material.uniforms.opacity.value = opacity
      mesh.visible = opacity > 0.001
    },
  }
}
