import type { Vector } from './aero'

export type RecordFlight = { distance: number; path: Vector[] }
export const pathSampleRate = 30
const key = 'aero-01.best.v1'

function validPoint(point: Vector) {
  return point && Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z)
}

export function readRecord(): RecordFlight | null {
  try {
    const record = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (record && Number.isFinite(record.distance) && record.distance >= 0 &&
      Array.isArray(record.path) && record.path.length > 1 && record.path.length < 6000 &&
      record.path.every(validPoint)) return record
  } catch {
    // Storage can be disabled or a saved entry may be incomplete.
  }
  return null
}

export function saveRecord(distance: number, path: Vector[], previous: RecordFlight | null) {
  const stored = readRecord()
  const best = stored && stored.distance > (previous?.distance ?? 0) ? stored : previous
  if (best && best.distance >= distance) return best
  const record = { distance, path }
  try {
    localStorage.setItem(key, JSON.stringify(record))
  } catch {
    // Keep the session record available when storage is full or disabled.
  }
  return record
}
