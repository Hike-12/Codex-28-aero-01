import * as THREE from 'three'
import { braceLimit, CEILING, DEG, gateClearance, LAUNCH_HEIGHT, sideLimit, turbineAt, type Flight } from '../physics/aero'

export type CameraView = 'tail' | 'side' | 'orbit'
export type Phase = 'tunnel' | 'release' | 'flight' | 'landed'

const clamp = THREE.MathUtils.clamp

export function cameraRig(canvas: HTMLCanvasElement) {
  const camera = new THREE.PerspectiveCamera(40, 1, 0.006, 240)
  const target = new THREE.Vector3()
  const offset = new THREE.Vector3()
  const goal = new THREE.Vector3()
  const forward = new THREE.Vector3()
  const inboard = new THREE.Vector3()
  const launchEye = new THREE.Vector3(-0.416, 0.105, 0.03)
  const worldUp = new THREE.Vector3(0, 1, 0)
  let phase: Phase = 'tunnel'
  let view: CameraView = 'tail'
  let inspector = 0
  let lowPanel = 0
  let width = 0
  let height = 0
  let orbit = 0
  let elevation = 0
  let zoom = 1
  let drag: { x: number; y: number; id: number } | null = null
  let ready = false
  let lookAhead = 0
  let flightBearing = 0
  let panelX = 0
  let panelY = 0

  function reset() {
    orbit = 38 * DEG
    elevation = 23 * DEG
    zoom = 1
    drag = null
    canvas.classList.remove('dragging')
  }
  reset()

  function interactive() {
    return phase === 'tunnel' || (phase === 'landed' && view === 'orbit')
  }
  function start(e: PointerEvent) {
    if (!interactive() || e.button !== 0 || !e.isPrimary) return
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
    canvas.setPointerCapture(e.pointerId)
    canvas.classList.add('dragging')
  }
  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id || !interactive()) return
    orbit += (e.clientX - drag.x) * 0.007
    elevation = clamp(elevation + (e.clientY - drag.y) * 0.005, 0.075, phase === 'tunnel' ? 0.70 : 1.36)
    if (phase === 'tunnel') orbit = clamp(orbit, -0.64, 1.71)
    drag.x = e.clientX
    drag.y = e.clientY
  }
  function stop() {
    drag = null
    canvas.classList.remove('dragging')
  }
  function wheel(e: WheelEvent) {
    if (!interactive()) return
    e.preventDefault()
    zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.8, 1.55)
  }
  canvas.addEventListener('pointerdown', start)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('lostpointercapture', stop)
  canvas.addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('dblclick', reset)

  function polar(distance: number) {
    goal.set(-Math.sin(orbit) * Math.cos(elevation), Math.sin(elevation), Math.cos(orbit) * Math.cos(elevation))
    return goal.multiplyScalar(distance)
  }

  function update(nextPhase: Phase, nextView: CameraView, flight: Flight | null, position: THREE.Vector3,
    release: number, dt: number, reduce: boolean) {
    const home = nextPhase === 'tunnel' && phase !== 'tunnel'
    const landing = nextPhase === 'landed' && phase !== 'landed'
    if (home || landing) reset()
    if (nextPhase !== phase) stop()
    phase = nextPhase
    view = nextView
    const smooth = !ready || home || reduce ? 1 : 1 - Math.exp(-dt * 10)
    let fov: number
    let dx = 0
    let dy = 0
    if (!flight) {
      const portion = 1 - release
      const available = Math.max(1, width - inspector)
      const top = lowPanel ? height < 650 ? 152 : 124 : height < 560 ? 82 : 0
      const bottom = lowPanel || (height < 560 ? 64 : 0)
      const visibleHeight = Math.max(height * 0.23, height - bottom - top)
      const desiredHeight = Math.max(0.327, 0.463 * visibleHeight / available)
      const frameHeight = desiredHeight * height / visibleHeight
      const labFov = 2 * Math.atan(frameHeight / (2 * 0.487 * zoom)) / DEG
      fov = THREE.MathUtils.lerp(labFov, width < 610 ? 61 : 46, release)
      panelX = THREE.MathUtils.lerp(panelX, inspector / 2, smooth)
      panelY = THREE.MathUtils.lerp(panelY, (bottom - top) / 2, smooth)
      dx = panelX * portion
      dy = panelY * portion
      target.set(-0.015 * portion, LAUNCH_HEIGHT - 0.024 * portion, 0)
      polar(0.487).lerp(launchEye, release)
      offset.lerp(goal, phase === 'release' ? 1 : smooth)
      flightBearing = 0
      lookAhead = 0
    } else {
      const portrait = width / height < 0.95
      const scale = portrait ? 1.2 : 1
      const speed = THREE.MathUtils.smoothstep(flight.airspeed, 4, 22)
      const landed = phase === 'landed'
      const bearingError = flight.yaw - flightBearing
      flightBearing += Math.atan2(Math.sin(bearingError), Math.cos(bearingError)) * smooth
      let lead = 0
      if (view === 'side') {
        goal.set(-0.079, landed ? 0.135 : 0.09, 0.71 * scale)
        goal.applyAxisAngle(worldUp, -flightBearing)
        fov = portrait ? 53 : 37
      } else if (landed && view === 'orbit') {
        polar(0.48 * scale)
        fov = (portrait ? 64 : 41) / zoom
      } else {
        const radius = (landed ? 0.59 : 0.68 + speed * 0.1) * scale
        const pitch = landed ? 0 : clamp(flight.pitch, -0.42, 0.44)
        const clearance = THREE.MathUtils.smoothstep(CEILING - position.y, 1, 3.6)
        goal.set(-radius, 0.16 - pitch * 0.49 * clearance, 0.014)
        goal.applyAxisAngle(worldUp, -flightBearing)
        lead = landed ? 0 : 0.14
        fov = (portrait ? 60 : 44) + (reduce || landed ? 0 : 9 * speed)
      }
      // Look back towards a wing near the wall from inside the clear aisle.
      if (!landed && Math.abs(position.z) > 4.2) {
        inboard.set(-0.32, 0.38, -Math.sign(position.z) * 0.51)
        goal.lerp(inboard, THREE.MathUtils.smoothstep(Math.abs(position.z), 4.2, 5.5))
      }
      offset.lerp(goal, smooth)
      lookAhead = THREE.MathUtils.lerp(lookAhead, lead, smooth)
      forward.set(Math.cos(flightBearing), 0, Math.sin(flightBearing))
      target.copy(position).addScaledVector(forward, lookAhead)
      target.y += lookAhead * 0.29
      if (landed) dy = -height * 0.045
    }
    if (!ready || home) camera.fov = fov
    else camera.fov = THREE.MathUtils.lerp(camera.fov, fov, smooth)
    camera.setViewOffset(width, height, dx, dy, width, height)
    camera.position.copy(target).add(offset)
    if (flight) {
      const eye = camera.position
      eye.z = clamp(eye.z, -sideLimit - 0.1, sideLimit + 0.1)
      eye.y = clamp(eye.y, 0.092, Math.min(CEILING - 0.78, braceLimit + 0.12 - Math.abs(eye.z)))
      const { halfWidth, face, top } = gateClearance
      if (Math.abs(eye.z) > face && eye.y < top) {
        const station = turbineAt(eye.x)
        if (station !== undefined) {
          if (position.y >= top) eye.y = top
          else if (Math.abs(position.z) <= face) eye.z = Math.sign(eye.z) * face
          else eye.x = station + Math.sign(position.x - station) * halfWidth
        }
      }
    }
    camera.lookAt(target)
    ready = true
  }

  return {
    camera, reset, update,
    resize(w: number, h: number, right: number, bottom: number) {
      if (width !== w || height !== h) ready = false
      width = Math.max(1, w)
      height = Math.max(1, h)
      inspector = right
      lowPanel = bottom
    },
    dispose() {
      canvas.removeEventListener('pointerdown', start)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('lostpointercapture', stop)
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('dblclick', reset)
    },
  }
}
