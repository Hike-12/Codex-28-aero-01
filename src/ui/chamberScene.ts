import * as THREE from 'three'
import { createChamber } from '../geometry/chamber'
import { createGlider } from '../geometry/glider'
import { advanceFlight, LAUNCH_HEIGHT, startFlight, STEP, type Flight, type Setup } from '../physics/aero'
import { createStreamlines } from '../shaders/streamlines'

export type Phase = 'ready' | 'launching' | 'flight' | 'landed'
export type View = 'perspective' | 'side'
type Inputs = { setup: Setup; smoke: boolean; view: View }
type Report = (phase: Phase, flight: Flight | null) => void

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

export function mountChamber(canvas: HTMLCanvasElement, read: () => Inputs, report: Report) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false })
  if (!context) return null
  const renderer = new THREE.WebGLRenderer({ canvas, context })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x1b1e20)
  scene.fog = new THREE.Fog(0x1b1e20, 6, 20)
  const camera = new THREE.PerspectiveCamera(38, 1, 0.055, 40)
  const target = new THREE.Vector3(0.18, 1.02, 0)
  camera.position.set(2.65, 2.48, 4.65)
  camera.lookAt(target)

  scene.add(new THREE.HemisphereLight(0xf8f3e8, 0x90908a, 2.08))
  const key = new THREE.DirectionalLight(0xfff3dc, 2.45)
  key.position.set(-2.5, 5.8, 2.4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.normalBias = 0.025
  key.shadow.camera.left = key.shadow.camera.bottom = -3
  key.shadow.camera.right = key.shadow.camera.top = 3
  scene.add(key, key.target)
  const fill = new THREE.DirectionalLight(0xbcc9cf, 0.75)
  fill.position.set(3, 1, -3)
  scene.add(fill)

  const chamber = createChamber()
  const glider = createGlider()
  const smoke = createStreamlines()
  scene.add(chamber.group, glider.group, smoke.lines)

  const observer = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas
    if (!clientWidth || !clientHeight) return
    camera.aspect = clientWidth / clientHeight
    camera.fov = camera.aspect < 1.25 ? 46 : 37
    camera.updateProjectionMatrix()
    renderer.setSize(clientWidth, clientHeight, false)
  })
  observer.observe(canvas)

  let phase: Phase = 'ready'
  let flight: Flight | null = null
  let runSetup: Setup | null = null
  let previous = 0
  let elapsed = 0
  let launchTime = 0
  let accumulator = 0
  let lastReport = 0
  let lastSmoke = -1
  let smokeFan = -1
  let smokeVent = -1
  let fold = 1
  let dihedral = -1
  let raf = 0
  let follow = 0
  const cameraGoal = new THREE.Vector3()

  function frame(now: number) {
    const dt = previous ? Math.min((now - previous) / 1000, 0.10) : 0
    previous = now
    elapsed += dt
    const input = read()
    const setup = runSetup ?? input.setup
    const quiet = reducedMotion.matches
    const transition = quiet ? 0.12 : 0.96

    if (phase === 'launching' && elapsed - launchTime >= transition) {
      flight = startFlight(setup)
      phase = 'flight'
      report(phase, flight)
    }
    if (phase === 'flight' && flight) {
      accumulator += dt
      while (accumulator >= STEP && !flight.landed) {
        flight = advanceFlight(flight, setup)
        accumulator -= STEP
      }
      if (flight.landed) {
        phase = 'landed'
        report(phase, flight)
      } else if (elapsed - lastReport > 0.08) {
        lastReport = elapsed
        report(phase, flight)
      }
    }
    const launchProgress = phase === 'launching' ? (elapsed - launchTime) / transition : 0
    const foldAmount = phase === 'launching' && !quiet
      ? THREE.MathUtils.smoothstep(launchProgress, 0.20, 0.86) : 1
    if (foldAmount !== fold || setup.dihedral !== dihedral) {
      glider.fold(foldAmount, setup.dihedral)
      fold = foldAmount
      dihedral = setup.dihedral
    }

    const inAir = flight !== null
    const x = flight?.position.x ?? 0
    const y = flight?.position.y ?? LAUNCH_HEIGHT
    const z = flight?.position.z ?? 0
    glider.group.position.set(x, y, z)
    glider.group.rotation.set(flight?.roll ?? 0, 0, phase === 'landed' ? 0 : (flight?.pitch ?? 0.075))
    const size = flight ? THREE.MathUtils.lerp(1.75, 0.19, THREE.MathUtils.smoothstep(flight.time, 0, 0.43)) : 1.75
    glider.group.scale.setScalar(size)
    follow = THREE.MathUtils.lerp(follow, x, quiet ? 1 : 1 - Math.exp(-dt * 9))

    const side = input.view === 'side'
    const tight = camera.aspect < 1.25
    const lookZ = THREE.MathUtils.clamp(z, -0.5, 0.5) * 0.6
    target.set(follow + (inAir ? 0.4 : 0.12), inAir ? Math.max(0.45, y * 0.73) : 1.08, lookZ)
    cameraGoal.set(follow + (side ? 0.1 : 2.48), (side ? 1.7 : 2.55) + (inAir ? y * 0.14 : 0), (tight ? 5.05 : 4.45) + lookZ)
    camera.position.lerp(cameraGoal, quiet ? 1 : 1 - Math.exp(-dt * 8))
    camera.lookAt(target)
    key.target.position.x = follow
    key.position.x = follow - 2.5
    if (!quiet) chamber.rotor.rotation.z -= dt * setup.fan / 100 * 8

    smoke.lines.visible = input.smoke
    smoke.lines.position.x = inAir ? follow * 0.75 : 0
    if (input.smoke && (elapsed - lastSmoke > 1 / 28 || smokeFan !== setup.fan || smokeVent !== setup.vent)) {
      smoke.update(quiet ? 0 : flight?.time ?? elapsed, setup, smoke.lines.position.x)
      lastSmoke = elapsed
      smokeFan = setup.fan
      smokeVent = setup.vent
    }
    renderer.render(scene, camera)
    canvas.dataset.phase = phase
    raf = requestAnimationFrame(frame)
  }

  raf = requestAnimationFrame(frame)
  return {
    launch() {
      if (phase === 'launching' || phase === 'flight') return
      runSetup = { ...read().setup }
      flight = null
      accumulator = 0
      launchTime = elapsed
      phase = 'launching'
      report(phase, null)
    },
    reset() {
      flight = null
      runSetup = null
      accumulator = 0
      phase = 'ready'
      report(phase, null)
    },
    dispose() {
      cancelAnimationFrame(raf)
      observer.disconnect()
      const materials = new Set<THREE.Material>()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          object.geometry.dispose()
          const list = Array.isArray(object.material) ? object.material : [object.material]
          for (const material of list) materials.add(material)
        }
      })
      for (const material of materials) material.dispose()
      key.shadow.dispose()
      renderer.dispose()
    },
  }
}
