import type { LngLat, Vec } from './types'

/** A local metric frame centred on a point: x east, y north, in metres. */
export interface LocalFrame {
  origin: LngLat
  toLocal: (p: LngLat) => Vec
  toLngLat: (p: Vec) => LngLat
}

// WGS84 metres per degree at a given latitude (series expansion, error well under 1 cm per km)
function metresPerDegree(latDeg: number): { lat: number; lon: number } {
  const phi = (latDeg * Math.PI) / 180
  return {
    lat: 111132.92 - 559.82 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi),
    lon: 111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi),
  }
}

export function localFrame(origin: LngLat): LocalFrame {
  const m = metresPerDegree(origin[1])
  return {
    origin,
    toLocal: ([lon, lat]) => [(lon - origin[0]) * m.lon, (lat - origin[1]) * m.lat],
    toLngLat: ([x, y]) => [origin[0] + x / m.lon, origin[1] + y / m.lat],
  }
}
