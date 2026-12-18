const paths = {
  plane: 'm3 9 18-5-5 16-5-6-4 3 1-5L3 9Zm5 3L21 4M11 14 21 4',
  arrow: 'M5 16 18 5M8 5h10v10',
  reset: 'M4 11a8 8 0 1 1 1.8 6M4 6v5h5',
  sound: 'M3 9v6h4l5 4V5L7 9H3Zm13 0a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12',
  mute: 'M3 9v6h4l5 4V5L7 9H3Zm13 1 5 5m0-5-5 5',
  smoke: 'M3 7h12c3 0 3-4 0-4M3 12h16c3 0 3-4 0-4M3 17h10c3 0 3 4 0 4',
  view: 'M4 8 12 4l8 4v8l-8 4-8-4V8Zm0 0 8 4 8-4m-8 4v8',
  settings: 'M5 5v14m7-14v14m7-14v14M2 9h6m1 6h6m1-6h6',
  target: 'M12 3v4m0 10v4M3 12h4m10 0h4M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0Z',
  signal: 'M4 18h16M5 15l4-4 3 2 6-7',
  chevron: 'm8 10 4 4 4-4',
} as const

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"
      stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}
