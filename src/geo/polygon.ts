import * as clip from 'polyclip-ts'
import type { MultiPolygon, Polygon, Ring, Vec } from './types'

export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]]
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]]
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k]
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1]
export const cross = (a: Vec, b: Vec) => a[0] * b[1] - a[1] * b[0]
export const length = (a: Vec) => Math.hypot(a[0], a[1])
export const unit = (a: Vec): Vec => scale(a, 1 / length(a))
export const rotate = (p: Vec, angle: number): Vec => {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]
}

export function signedArea(ring: Ring): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) sum += cross(ring[i], ring[(i + 1) % ring.length])
  return sum / 2
}

export const ensureCCW = (ring: Ring): Ring => (signedArea(ring) < 0 ? [...ring].reverse() : ring)

export const polygonArea = (poly: Polygon) =>
  poly.reduce((sum, ring, i) => sum + (i === 0 ? 1 : -1) * Math.abs(signedArea(ring)), 0)

export const multiArea = (mp: MultiPolygon) => mp.reduce((sum, p) => sum + polygonArea(p), 0)

export interface Edge {
  index: number
  a: Vec
  b: Vec
  length: number
  /** Unit vector from a to b. */
  dir: Vec
  /** Unit normal pointing out of a counter-clockwise ring. */
  outward: Vec
}

export function edges(ring: Ring): Edge[] {
  return ring.map((a, index) => {
    const b = ring[(index + 1) % ring.length]
    const dir = unit(sub(b, a))
    return { index, a, b, length: length(sub(b, a)), dir, outward: [dir[1], -dir[0]] }
  })
}

export function distanceToSegment(p: Vec, a: Vec, b: Vec): number {
  const ab = sub(b, a)
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab)))
  return length(sub(p, add(a, scale(ab, t))))
}

export function pointInRing(p: Vec, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export const pointInPolygon = (p: Vec, poly: Polygon) =>
  pointInRing(p, poly[0]) && !poly.slice(1).some((hole) => pointInRing(p, hole))

export const pointInMulti = (p: Vec, mp: MultiPolygon) => mp.some((poly) => pointInPolygon(p, poly))

/** Shortest distance between two rings' boundaries, or 0 if they overlap. */
export function ringDistance(r1: Ring, r2: Ring): number {
  if (r1.some((p) => pointInRing(p, r2)) || r2.some((p) => pointInRing(p, r1))) return 0
  let best = Infinity
  for (const [ra, rb] of [[r1, r2], [r2, r1]] as const) {
    for (const p of ra) {
      for (let i = 0; i < rb.length; i++) best = Math.min(best, distanceToSegment(p, rb[i], rb[(i + 1) % rb.length]))
    }
  }
  return best
}

// polyclip-ts works on closed rings; these convert at the boundary
const close = (ring: Ring): [number, number][] => [...ring, ring[0]]
const open = (ring: [number, number][]): Ring => ring.slice(0, -1) as Ring
const toClip = (mp: MultiPolygon) => mp.map((poly) => poly.map(close))
const fromClip = (mp: [number, number][][][]): MultiPolygon =>
  mp.map((poly) => poly.map(open)).filter((poly) => poly[0].length >= 3)

// polyclip mis-subtracts many overlapping clip shapes at once (deep plots came out empty), so merge them first
export const difference = (a: MultiPolygon, ...b: MultiPolygon[]): MultiPolygon => {
  const cuts = b.filter((m) => m.length > 0)
  if (cuts.length === 0) return a
  const [first, ...rest] = cuts.flatMap((m) => m.map((poly): MultiPolygon => [poly]))
  return fromClip(clip.difference(toClip(a), clip.union(toClip(first), ...rest.map(toClip))))
}
export const intersection = (a: MultiPolygon, b: MultiPolygon): MultiPolygon =>
  fromClip(clip.intersection(toClip(a), toClip(b)))
export const union = (a: MultiPolygon, ...b: MultiPolygon[]): MultiPolygon =>
  fromClip(clip.union(toClip(a), ...b.map(toClip)))

/** Rectangle covering everything within `width` of the segment a-b on both sides, flat ends. */
export function segmentBand(a: Vec, b: Vec, width: number): Ring {
  const d = unit(sub(b, a))
  const n: Vec = scale([-d[1], d[0]], width)
  return [sub(a, n), sub(b, n), add(b, n), add(a, n)]
}

export function disk(centre: Vec, radius: number, segments = 32): Ring {
  return Array.from({ length: segments }, (_, i) => {
    const t = (2 * Math.PI * i) / segments
    return [centre[0] + radius * Math.cos(t), centre[1] + radius * Math.sin(t)] as Vec
  })
}

/** Interior angle at vertex i of a counter-clockwise ring, in radians. */
export function interiorAngle(ring: Ring, i: number): number {
  const prev = ring[(i - 1 + ring.length) % ring.length]
  const next = ring[(i + 1) % ring.length]
  const u = unit(sub(prev, ring[i]))
  const v = unit(sub(next, ring[i]))
  const angle = Math.atan2(cross(v, u), dot(v, u))
  return angle < 0 ? angle + 2 * Math.PI : angle
}

export function bbox(points: Vec[]): [number, number, number, number] {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/** Drop corners closer than `minGap` to the next one (zero-length edges break the offsets). */
export function dedupeRing(ring: Ring, minGap = 0.5): Ring {
  const out: Ring = []
  for (const p of ring) if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) >= minGap) out.push(p)
  while (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < minGap) out.pop()
  return out
}

const turn = (o: Vec, a: Vec, b: Vec) => cross(sub(a, o), sub(b, o))
const segmentsCross = (a: Vec, b: Vec, c: Vec, d: Vec) =>
  turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0

/** True when two non-neighbouring edges of the ring cross. */
export function selfIntersects(ring: Ring): boolean {
  const n = ring.length
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (segmentsCross(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return true
    }
  }
  return false
}
