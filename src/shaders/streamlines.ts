import * as THREE from 'three'
import { windAt, type Airflow } from '../physics/aero'

const steps = 56
const streams = 54
const length = 14

export function createStreamlines() {
  const geometry = new THREE.BufferGeometry()
  const positions = new THREE.BufferAttribute(new Float32Array(streams * steps * 6), 3)
  positions.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', positions)
  const phases = new Float32Array(streams * steps * 2)
  const strengths = new Float32Array(phases.length)
  for (let row = 0; row < streams; row++) {
    for (let i = 0; i < steps; i++) {
      const index = (row * steps + i) * 2
      phases[index] = i / steps + row * 0.379
      phases[index + 1] = (i + 1) / steps + row * 0.379
      strengths[index] = strengths[index + 1] = 0.30 + (row % 5) * 0.11
    }
  }
  geometry.setAttribute('phase', new THREE.BufferAttribute(phases, 1))
  geometry.setAttribute('strength', new THREE.BufferAttribute(strengths, 1))

  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { clock: { value: 0 }, flow: { value: 0.4 }, ink: { value: new THREE.Color(0xb8c0be) } },
    vertexShader: `
      attribute float phase;
      attribute float strength;
      varying float vPhase;
      varying float vStrength;
      varying float vX;
      void main() {
        vPhase = phase;
        vStrength = strength;
        vX = position.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float clock;
      uniform float flow;
      uniform vec3 ink;
      varying float vPhase;
      varying float vStrength;
      varying float vX;
      void main() {
        float pulse = pow(0.5 + 0.5 * cos(6.283 * (vPhase * 2.0 + clock * (0.18 + flow * 0.34))), 5.0);
        float fade = smoothstep(-4.0, -2.0, vX) * (1.0 - smoothstep(7.0, 10.0, vX));
        gl_FragColor = vec4(ink, (0.08 + pulse * 0.46) * vStrength * fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const lines = new THREE.LineSegments(geometry, material)
  lines.frustumCulled = false

  function update(time: number, air: Airflow, origin: number) {
    material.uniforms.clock.value = time
    material.uniforms.flow.value = air.fan / 100
    for (let row = 0; row < streams; row++) {
      let x = 10
      let y = 0.38 + Math.floor(row / 9) * 0.26 + (row % 3) * 0.027
      let z = (row % 9 - 4) * 0.30
      for (let step = steps - 1; step >= 0; step--) {
        const i = (row * steps + step) * 2
        positions.setXYZ(i + 1, x, y, z)
        const wind = windAt(x + origin, y, z, time, air)
        const advection = (length / steps) / Math.max(0.6, 0.6 - wind.x)
        x -= length / steps
        y += wind.y * advection
        z += wind.z * advection
        positions.setXYZ(i, x, y, z)
      }
    }
    positions.needsUpdate = true
  }

  return { lines, update }
}
