export function createChamberAudio() {
  let context: AudioContext | undefined
  let motor: AudioBufferSourceNode | undefined
  let gain: GainNode | undefined

  async function enable(fan: number) {
    if (!context) {
      context = new AudioContext()
      const length = context.sampleRate * 2
      const buffer = context.createBuffer(1, length, context.sampleRate)
      const samples = buffer.getChannelData(0)
      let previous = 0
      for (let i = 0; i < length; i++) {
        previous = (previous + 0.025 * (Math.random() * 2 - 1)) / 1.025
        samples[i] = previous * 2
      }
      motor = context.createBufferSource()
      motor.buffer = buffer
      motor.loop = true
      gain = context.createGain()
      gain.gain.value = 0
      motor.connect(gain).connect(context.destination)
      motor.start()
    }
    await context.resume()
    setFan(fan)
  }

  function setFan(fan: number) {
    if (context && gain) gain.gain.setTargetAtTime(fan / 100 * 0.17, context.currentTime, 0.15)
  }

  function launch() {
    if (!context || context.state !== 'running') return
    const now = context.currentTime
    const tone = context.createOscillator()
    const envelope = context.createGain()
    tone.frequency.setValueAtTime(280, now)
    tone.frequency.exponentialRampToValueAtTime(118, now + 0.23)
    envelope.gain.setValueAtTime(0.05, now)
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.23)
    tone.connect(envelope).connect(context.destination)
    tone.start()
    tone.stop(now + 0.24)
  }

  return { enable, setFan, launch, mute: () => context?.suspend(), dispose: () => context?.close() }
}
