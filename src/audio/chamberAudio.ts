export function createChamberAudio() {
  const context = new AudioContext()
  const master = context.createGain()
  master.gain.value = 0
  master.connect(context.destination)
  const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  const turbine = context.createOscillator()
  const motor = context.createGain()
  motor.gain.value = 0
  turbine.type = 'triangle'
  turbine.connect(motor).connect(master)
  turbine.start()

  const air = context.createBufferSource()
  air.buffer = noise
  air.loop = true
  const band = context.createBiquadFilter()
  band.type = 'lowpass'
  const wind = context.createGain()
  wind.gain.value = 0
  air.connect(band).connect(wind).connect(master)
  air.start()

  let enabled = false
  let lastCrease = -1
  function burst(frequency: number, volume: number, duration: number, delay = 0) {
    if (!enabled) return
    const sound = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const level = context.createGain()
    const start = context.currentTime + delay
    sound.buffer = noise
    filter.type = 'bandpass'
    filter.Q.value = 0.9
    filter.frequency.setValueAtTime(frequency, start)
    filter.frequency.exponentialRampToValueAtTime(frequency * 0.46, start + duration)
    level.gain.setValueAtTime(0.0001, start)
    level.gain.exponentialRampToValueAtTime(volume, start + 0.008)
    level.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    sound.connect(filter).connect(level).connect(master)
    sound.start(start, Math.random())
    sound.stop(start + duration)
  }

  return {
    async setEnabled(value: boolean) {
      if (value) await context.resume()
      enabled = value
      master.gain.setTargetAtTime(value ? 0.55 : 0, context.currentTime, 0.016)
    },
    speed(airspeed: number, tunnel: boolean) {
      const t = context.currentTime
      turbine.frequency.setTargetAtTime(48 + airspeed * 2.35, t, 0.09)
      motor.gain.setTargetAtTime(tunnel ? 0.034 : 0, t, 0.09)
      band.frequency.setTargetAtTime(140 + airspeed * (tunnel ? 23 : 59), t, 0.09)
      wind.gain.setTargetAtTime(Math.min(0.48, airspeed * (tunnel ? 0.009 : 0.021)), t, 0.09)
    },
    crease() {
      if (context.currentTime - lastCrease < 0.045) return
      lastCrease = context.currentTime
      burst(4800 + Math.random() * 1800, 0.088, 0.085)
      burst(2700, 0.038, 0.092, 0.024)
    },
    release() {
      burst(170, 0.86, 0.22)
      burst(2900, 0.43, 0.77, 0.044)
      burst(630, 0.3, 0.39, 0.16)
    },
    launch() {
      burst(840, 0.44, 0.54)
      burst(3900, 0.19, 0.18)
    },
    tap(speed: number) {
      burst(240, 0.61, 0.16)
      burst(1600, Math.min(0.35, speed * 0.031), 0.32)
      burst(3100, 0.12, 0.44, 0.05)
    },
    dispose: () => context.close(),
  }
}

export type ChamberAudio = ReturnType<typeof createChamberAudio>
