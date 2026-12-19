import * as THREE from 'three'
import type { ChamberAudio } from '../audio/chamberAudio'
import { createChamber } from '../geometry/chamber'
import { createEffects } from '../geometry/flightEffects'
import { createGlider } from '../geometry/glider'
import { createHall } from '../geometry/hall'
import { surfaceHeight } from '../geometry/hallSurfaces'
import { createInstruments } from '../geometry/instruments'
import { finishes, studioLights } from '../geometry/studio'
import { advanceFlight, airframe, LAUNCH_HEIGHT, startFlight, STEP, tunnelForces,
  type Airframe, type Flight, type Setup, type Vector } from '../physics/aero'
import { pathSampleRate, readRecord, saveRecord } from '../physics/record'
import { createStreamlines } from '../shaders/streamlines'
import { cameraRig, type CameraView, type Phase } from './camera'

export type Snapshot = {
  phase: Phase
  flight: Flight | null
  best: number | null
  newBest: boolean
  profile: { path: readonly Vector[]; peak: number } | null
}
type Controls = { setup: Setup; vectors: boolean; view: CameraView; audio: ChamberAudio | null }

function releaseResources(scene: THREE.Scene) {
  const resources = new Set<{ dispose(): void }>()
  if (scene.environment) resources.add(scene.environment)
  scene.traverse((object) => {
    if (object instanceof THREE.InstancedMesh || object instanceof THREE.DirectionalLight) resources.add(object)
    if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points ||
      object instanceof THREE.Sprite) {
      resources.add(object.geometry)
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const item of materials) {
        resources.add(item)
        for (const value of Object.values(item)) if (value instanceof THREE.Texture) resources.add(value)
      }
    }
  })
  resources.forEach((resource) => resource.dispose())
}

function rest(body: THREE.Group, flight: Flight, plane: Airframe, elapsed: number, quiet: boolean) {
  const progress = quiet ? 1 : Math.min(elapsed / 0.62, 1)
  const slide = (1 - (1 - progress) ** 3) * 0.031
  const remaining = Math.exp(-progress * 7) * (1 - progress)
  const bounce = Math.sin(progress * 14)
  const hop = Math.min(0.035, Math.abs(flight.velocity.y) * 0.009) * Math.abs(bounce) * remaining
  const pitch = (flight.pitch + 0.61 * bounce) * remaining
  const roll = (flight.roll + 0.43 * Math.sin(progress * 19)) * remaining
  body.position.set(flight.position.x + flight.velocity.x * slide,
    plane.groundHeight + hop + Math.abs(Math.sin(roll)) * plane.span * 0.28,
    flight.position.z + flight.velocity.z * slide)
  body.rotation.set(roll, -flight.yaw, pitch, 'YZX')
}

export function mountChamber(canvas: HTMLCanvasElement, frame: HTMLElement, read: () => Controls,
  report: (data: Snapshot) => void, ready: () => void) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
  if (!context) return null
  const renderer = new THREE.WebGLRenderer({ canvas, context })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xd7d9d8)
  scene.fog = new THREE.FogExp2(0xd3d7d8, 0.015)
  scene.environment = studioLights()
  scene.environmentIntensity = 0.38
  const camera = cameraRig(canvas)
  const m = finishes()
  const chamber = createChamber(m)
  const glider = createGlider()
  const body = glider.group
  const smoke = createStreamlines()
  const instruments = createInstruments()
  const effects = createEffects(m)
  const hall = createHall(m)
  // Keep the local lab light in the scene as it falls out of range. Changing the
  // light count would recompile every lit material as the glider exits the collar.
  scene.add(chamber.group, chamber.light, body, smoke.mesh, instruments.group, effects.group, hall.group)

  const ambient = new THREE.HemisphereLight(0xfffefa, 0xa1a6ae, 0.94)
  const key = new THREE.DirectionalLight(0xfff5e7, 1.49)
  key.position.set(-0.185, LAUNCH_HEIGHT + 0.70, -0.33)
  key.target.position.set(0, LAUNCH_HEIGHT, 0)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 11
  key.shadow.normalBias = 0.00038
  key.shadow.bias = -0.00012
  Object.assign(key.shadow.camera, { near: 0.04, far: 1.5, top: 0.31, bottom: -0.31, left: -0.31, right: 0.31 })
  key.shadow.camera.updateProjectionMatrix()
  const rim = new THREE.DirectionalLight(0xeaf5ff, 0.92)
  rim.position.set(1, 0.14, 0.65)
  scene.add(key, key.target, rim, ambient)

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  function resize() {
    const width = Math.max(1, canvas.clientWidth)
    const height = Math.max(1, canvas.clientHeight)
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(3200000 / (width * height)))
    if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
      renderer.setPixelRatio(ratio)
      renderer.setSize(width, height, false)
    }
    // The poster and the live camera share the part of the tunnel clear of controls.
    camera.resize(width, height, width - frame.offsetWidth, height - frame.offsetHeight)
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  observer.observe(frame)

  let phase: Phase = 'tunnel'
  let flight: Flight | null = null
  let previousDesign = read().setup
  let plane = airframe(previousDesign)
  let target = plane
  let changed = true
  let updatePrediction = true
  let best = readRecord()
  let newBest = false
  let path: Vector[] = []
  let peak = LAUNCH_HEIGHT
  let elapsed = 0
  let phaseTime = 0
  let accumulator = 0
  let sinceImpact = 0
  let previous = 0
  let lastReport = 0
  let lastAudio = 0
  let frameId = 0
  let reducedFrame = false
  let firstFrame = true

  function publish() {
    canvas.dataset.phase = phase
    report({ phase, flight, best: best?.distance ?? null, newBest, profile: phase === 'landed' ? { path, peak } : null })
    lastReport = elapsed
  }

  function model(dt: number, immediate: boolean) {
    const design = read().setup
    if (design !== previousDesign) {
      previousDesign = design
      target = airframe(design)
      changed = true
      updatePrediction = true
    }
    if (!changed) return
    const eased = { ...plane }
    const blend = immediate ? 1 : 1 - Math.exp(-dt * 19)
    changed = false
    for (const field of Object.keys(plane) as (keyof Airframe)[]) {
      const delta = target[field] - plane[field]
      if (Math.abs(delta) < 0.000001 || immediate) eased[field] = target[field]
      else {
        changed = true
        eased[field] += delta * blend
      }
    }
    plane = eased
    const forces = tunnelForces(plane)
    glider.fold(plane)
    body.position.set(0, LAUNCH_HEIGHT, 0)
    body.rotation.set(0, 0, plane.pitch, 'YZX')
    smoke.shape(plane, forces)
    instruments.position(plane, forces)
    if (updatePrediction) {
      instruments.predict(target)
      updatePrediction = false
    }
    renderer.shadowMap.needsUpdate = true
  }

  function launch() {
    if (firstFrame || phase !== 'tunnel' || context!.isContextLost()) return
    model(0, true)
    phase = 'release'
    phaseTime = 0
    path = [{ x: 0, y: LAUNCH_HEIGHT, z: 0 }]
    peak = LAUNCH_HEIGHT
    effects.prepare(best)
    read().audio?.release()
    publish()
  }

  function reset() {
    if (firstFrame) return
    phase = 'tunnel'
    flight = null
    path = []
    changed = true
    reducedFrame = false
    newBest = false
    phaseTime = sinceImpact = accumulator = 0
    camera.reset()
    model(0, true)
    publish()
  }

  function advance(dt: number, quiet: boolean) {
    if (!flight) return
    if (!flight.landed) {
      accumulator += dt
      while (accumulator >= STEP && !flight.landed) {
        flight = advanceFlight(flight, plane)
        peak = Math.max(peak, flight.position.y)
        if (!flight.landed && flight.time >= path.length / pathSampleRate) path.push(flight.position)
        accumulator -= STEP
      }
      if (flight.landed) {
        read().audio?.tap(flight.airspeed)
        path.push(flight.position)
        const result = saveRecord(flight.position.x, path, best)
        newBest = result.path === path
        best = result
      }
    }
    if (flight.landed) {
      sinceImpact += dt
      rest(body, flight, plane, sinceImpact, quiet)
      if (phase !== 'landed' && (sinceImpact >= 0.64 || quiet)) {
        phase = 'landed'
        phaseTime = 0
        publish()
      }
    } else {
      body.position.copy(flight.position)
      body.rotation.set(flight.roll, -flight.yaw, flight.pitch, 'YZX')
    }
    if (body.position.y < 0.22) glider.clearFloor(surfaceHeight(body.position.x, body.position.z))
    if (phase === 'flight' && elapsed - lastReport > 1 / 15) publish()
  }

  function render(now: number) {
    const dt = previous ? Math.min((now - previous) / 1000, 0.1) : 0
    previous = now
    elapsed += dt
    phaseTime += dt
    const quiet = reduced.matches
    const { view, vectors, audio } = read()
    if (phase === 'tunnel') model(dt, quiet || !reducedFrame)
    const duration = quiet ? 0.24 : 1.34
    const sequence = phase === 'tunnel' ? 0 : phase === 'release' ? Math.min(1, phaseTime / duration) : 1
    const retract = THREE.MathUtils.smoothstep(sequence, 0.66, 1)
    const aperture = THREE.MathUtils.smoothstep(sequence, 0.28, 0.90)
    const turning = quiet ? Math.floor(sequence) : THREE.MathUtils.smoothstep(sequence, 0, 0.83)
    if (phase === 'release' && sequence === 1) {
      phase = 'flight'
      phaseTime = 0
      flight = startFlight(plane)
      audio?.launch()
      publish()
    } else if (phase === 'flight' || phase === 'landed') {
      // Briefly slow the view through the collar, preserving each fixed physics step.
      const speed = quiet || phase === 'landed' ? 1 : 0.14 + 0.86 * THREE.MathUtils.smoothstep(phaseTime - dt / 2, 0, 0.26)
      advance(dt * speed, quiet)
    }
    chamber.group.visible = !flight || flight.time < 0.29
    if (chamber.group.visible) {
      chamber.update(plane, aperture, retract)
      if (phase === 'release') renderer.shadowMap.needsUpdate = true
    }
    // Upload the hangar while the closed doors still hide it. Its first draw
    // otherwise synchronizes the GPU as the doors begin to slide.
    hall.group.visible = firstFrame || sequence > 0.18
    effects.group.visible = !!flight
    if (hall.group.visible) hall.animate(quiet ? 0 : elapsed, flight?.time ?? 0)
    instruments.group.visible = phase === 'tunnel'
    instruments.vectors.visible = vectors
    smoke.animate(quiet ? 0 : dt, plane.speed, 1 - THREE.MathUtils.smoothstep(sequence, 0, 0.57))
    if (flight) effects.animate(body, glider.tips, flight, sinceImpact)
    key.shadow.intensity = 1 - retract
    // Skylight bays alternate with shadow from the concrete crossbeams.
    const sunlight = flight && !quiet ? 0.5 + 0.5 * Math.cos((body.position.x - 2.2) * 2 * Math.PI / 5) : 0.5
    key.intensity = 1.49 - retract * (0.74 - sunlight * 0.44)
    ambient.intensity = 0.94 - retract * 0.19
    camera.update(phase, view, flight, body.position, turning, dt, quiet, vectors)
    if (phase === 'tunnel' && vectors) instruments.annotate(camera.camera, canvas.clientWidth, canvas.clientHeight)
    if (audio && elapsed - lastAudio > 0.07) {
      audio.speed(flight ? flight.landed ? 0 : flight.airspeed : plane.speed * (1 - aperture), !flight)
      lastAudio = elapsed
    }
    renderer.render(scene, camera.camera)
    if (firstFrame) {
      firstFrame = false
      publish()
      ready()
    }
    reducedFrame = true
    frameId = requestAnimationFrame(render)
  }
  let disposed = false
  model(0, true)
  // Precompile the hall and the optional instrumentation along with the chamber.
  const prepared = renderer.compileAsync(scene, camera.camera).then(() => {
    if (!disposed) frameId = requestAnimationFrame(render)
  })
  return {
    launch, reset, prepared, resetCamera: camera.reset,
    dispose() {
      disposed = true
      cancelAnimationFrame(frameId)
      observer.disconnect()
      camera.dispose()
      releaseResources(scene)
      renderer.dispose()
    },
  }
}
