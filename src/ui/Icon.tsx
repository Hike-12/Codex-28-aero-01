const paths = {
  reset: 'M4 11a8 8 0 1 1 1.8 6M4 6v5h5',
  sound: 'M3 9v6h4l5 4V5L7 9H3Zm13 0a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12',
  mute: 'M3 9v6h4l5 4V5L7 9H3Zm13 1 5 5m0-5-5 5',
  smoke: 'M2 7h5c4 0 6-3 10-3h5M2 12h6c4 0 6-2 9-2h5M2 17h6c4 0 6 3 9 3h5',
  vectors: 'M3 20h17m-3-3 3 3-3 3M5 20V3m-3 3 3-3 3 3M5 20 18 7h-5m5 0v5',
  controls: 'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4h4v4H8zM14 10h4v4h-4zM6 16h4v4H6z',
  orbit: 'M5 10Q2 11 2 13c0 2.1 4.5 4 10 4s10-1.9 10-4q0-2-4-3m-9 4 3 3-3 3M5 12a7 7 0 0 1 14 0',
  trophy: 'M7 4h10v4q0 7-5 7T7 8V4ZM7 6H3q0 6 5 6m9-6h4q0 6-5 6m-4 3v5m-4 0h8',
  plane: 'M2.5 10.4 21 3.2 14.5 21l-3.3-7.4-8.7-3.2Zm8.7 3.2L21 3.2',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink: 'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
  layers: 'm3 8 9-4 9 4-9 4-9-4Zm0 4 9 4 9-4M3 16l9 4 9-4',
  down: 'm6 9 6 6 6-6',
  replay: 'M4 7h12a5 5 0 1 1 0 10h-4M8 3 4 7l4 4',
  tail: 'm2 10 9 3 1-6 1 6 9-3m-10 3v4',
  side: 'M2 16h20L3 8l4 5-5 3Zm20 0L7 13',
}

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"
      stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}

export function Mark() {
  return <svg viewBox="0 0 36 32" width="34" height="31" fill="currentColor" aria-hidden="true">
    <path d="M1 25.4 32.4 1.7 16.5 25.4H1Zm17.9 0L34.7 1.7 27.4 30l-8.5-4.6Z" />
  </svg>
}
