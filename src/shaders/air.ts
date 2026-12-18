import * as THREE from 'three'
import { vents } from '../physics/aero'
import { randomSequence } from '../geometry/studio'
import { bay, hallLength } from '../geometry/hallSurfaces'

export function createAir() {
  const group = new THREE.Group()
  const random = randomSequence(11)
  const clock = { value: 0 }
  const plumePower = { value: 1 }
  const shafts = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.5, 11.5), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      varying vec2 vUv;
      varying float distanceFade;
      void main() {
        vUv = uv;
        vec4 p = instanceMatrix * vec4(position,1.);
        p.x += 1.8 * (1.0 - uv.y);
        p.z += 3.2 * (1.0 - uv.y);
        distanceFade = 1. - smoothstep(6., 40., distance(p.xyz,cameraPosition));
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying float distanceFade;
      void main() {
        float softness = smoothstep(0., .34, vUv.x) * (1. - smoothstep(.61, 1., vUv.x));
        float opacity = smoothstep(0., .65, vUv.y) * .10 + .018;
        gl_FragColor = vec4(1., .98, .91, softness * opacity * distanceFade);
      }`,
  }), hallLength / bay)
  for (let i = 0; i < shafts.count; i++) {
    shafts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(bay * i + 2, 5.52, -2))
  }
  group.add(shafts)
  const dustGeometry = new THREE.BufferGeometry()
  const dust = new Float32Array(2600 * 3)
  for (let i = 0; i < dust.length; i += 3) {
    dust[i] = random() * 32
    dust[i + 1] = random() * 10
    dust[i + 2] = random() * 14 - 7
  }
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dust, 3))
  const particles = new THREE.Points(dustGeometry, new THREE.ShaderMaterial({
    uniforms: { clock }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float clock;
      varying float brightness;
      void main() {
        vec3 p = position;
        p.x = mod(p.x - cameraPosition.x + 8. + 0.13 * clock,32.) - 8. + cameraPosition.x;
        p.y += .18 * sin(p.x + p.z + clock * .54);
        p.z += .25 * cos(p.x + clock * .6);
        vec4 camera = viewMatrix * vec4(p,1.);
        float d = length(camera.xyz);
        gl_Position = projectionMatrix * camera;
        gl_PointSize = clamp(8. / d,1.,3.);
        brightness = (1. - smoothstep(7., 20., d)) * (.3 + .24 * sin(p.y * 14.));
      }`,
    fragmentShader: `
      varying float brightness;
      void main() {
        gl_FragColor = vec4(1.,.975,.89,brightness * (1. - smoothstep(.12,.50,length(gl_PointCoord - .5))));
      }`,
  }))
  particles.frustumCulled = false
  group.add(particles)

  const streaks: number[] = []
  const ends: number[] = []
  for (const x of vents) {
    for (let i = 0; i < 148; i++) {
      const ax = x - 0.94 + random() * 1.88
      const az = (random() - 0.5) * 3.6
      const offset = random()
      streaks.push(ax, offset, az, ax, offset, az)
      ends.push(0, 1)
    }
  }
  const plume = new THREE.BufferGeometry()
  plume.setAttribute('position', new THREE.Float32BufferAttribute(streaks, 3))
  plume.setAttribute('end', new THREE.Float32BufferAttribute(ends, 1))
  const ventsDust = new THREE.LineSegments(plume, new THREE.ShaderMaterial({
    uniforms: { clock, plumePower }, depthWrite: false, transparent: true,
    vertexShader: `
      uniform float clock;
      uniform float plumePower;
      attribute float end;
      varying float alpha;
      void main() {
        float age = fract(position.y + clock * (.5 + .15 * cos(position.x * 67.)));
        vec3 p = position;
        p.y = .05 + age * 5. * plumePower + end * (.12 + position.y * .20);
        p.x += sin(p.y * 1.7 + clock + position.x) * age * .32;
        p.z += cos(age + position.z * 10.) * age * .22;
        alpha = plumePower * (.56 - end * .41) * (1. - age) * (1. - smoothstep(17., 55., distance(cameraPosition, p)));
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      varying float alpha;
      void main() { gl_FragColor = vec4(1.,.96,.87,alpha); }`,
  }))
  ventsDust.frustumCulled = false
  group.add(ventsDust)
  return { group, clock, plumePower }
}
