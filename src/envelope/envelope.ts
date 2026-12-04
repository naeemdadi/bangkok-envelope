import { add, difference, disk, dot, edges, interiorAngle, scale, segmentBand, sub } from '../geo/polygon'
import type { Edge } from '../geo/polygon'
import type { MultiPolygon, Ring, Vec } from '../geo/types'
import {
  CENTRELINE_SETBACK_M, CORNER_SPLAY_M, CORNER_SPLAY_MAX_ANGLE_DEG, CORNER_SPLAY_ROAD_RANGE_M, HEIGHT_PLANE_RATIO,
  MEDIUM_ROAD_SETBACK_SHARE, MR33_BOUNDARY_M, NARROW_ROAD_M, OPENINGS_SETBACK_M, OPPOSITE_ROADS_MAX_GAP_M,
  ROAD_BAND_M, WIDE_ROAD_M, WIDE_ROAD_SETBACK_M,
} from '../rules/constants'
import type { Frontage, NoteId, SiteInput } from '../rules/types'

/** Setback from the plot line for a building over 2 storeys or 8 m (BMA 50, MR 55 41). */
export function roadSetback(widthM: number): number {
  if (widthM < NARROW_ROAD_M) return Math.max(0, CENTRELINE_SETBACK_M - widthM / 2)
  if (widthM <= WIDE_ROAD_M) return widthM * MEDIUM_ROAD_SETBACK_SHARE
  return WIDE_ROAD_SETBACK_M
}

/** Required distance from each plot edge. `mr33` adds the 6 m of MR 33 clause 4 everywhere. */
export function edgeSetbacks(input: SiteInput, mr33: boolean): number[] {
  return edges(input.plot).map((e) => {
    const f = input.frontages.find((fr) => fr.edge === e.index)
    let s = f ? roadSetback(f.widthM) : OPENINGS_SETBACK_M
    if (mr33) s = Math.max(s, MR33_BOUNDARY_M)
    if (f?.band) s = Math.max(s, ROAD_BAND_M)
    return s
  })
}

/** Triangles cut off at corners between two road edges (BMA 51 corner splay). */
function cornerSplays(input: SiteInput): Ring[] {
  const ring = input.plot
  const deg = (r: number) => (r * 180) / Math.PI
  const [lo, hi] = CORNER_SPLAY_ROAD_RANGE_M
  const out: Ring[] = []
  ring.forEach((v, i) => {
    const before = input.frontages.find((f) => f.edge === (i - 1 + ring.length) % ring.length)
    const after = input.frontages.find((f) => f.edge === i)
    if (!before || !after || deg(interiorAngle(ring, i)) >= CORNER_SPLAY_MAX_ANGLE_DEG) return
    if (![before, after].some((f) => f.widthM >= lo && f.widthM <= hi)) return
    const toPrev = sub(ring[(i - 1 + ring.length) % ring.length], v)
    const toNext = sub(ring[(i + 1) % ring.length], v)
    const p = add(v, scale(toPrev, CORNER_SPLAY_M / Math.hypot(...toPrev)))
    const n = add(v, scale(toNext, CORNER_SPLAY_M / Math.hypot(...toNext)))
    out.push([v, n, p])
  })
  return out
}

/** Area a building may stand on: the plot minus a round-ended band of each edge's setback. */
export function buildableFootprint(input: SiteInput, mr33: boolean): MultiPolygon {
  const setbacks = edgeSetbacks(input, mr33)
  const cuts: MultiPolygon = []
  edges(input.plot).forEach((e, i) => {
    const s = setbacks[i]
    if (s <= 0) return
    cuts.push([segmentBand(e.a, e.b, s)], [disk(e.a, s)], [disk(e.b, s)])
  })
  cornerSplays(input).forEach((t) => cuts.push([t]))
  input.plannedReserves.forEach((r) => cuts.push([r]))
  return difference([[input.plot]], cuts)
}

export interface HeightControl {
  /** Frontages whose 2:1 plane limits height. With several, the lowest plane wins at each point. */
  roads: Frontage[]
  note?: NoteId
  /** Corner plot under MR 55 46: building length along the narrower road is capped. */
  cornerNarrowEdge?: number
}

const sharesVertex = (n: number, a: number, b: number) => (a + 1) % n === b || (b + 1) % n === a

/** Which frontage controls the height plane (MR 55 44 to 46, BMA 49). */
export function heightControl(input: SiteInput): HeightControl {
  const fr = input.frontages
  if (fr.length <= 1) return { roads: fr }
  const es = edges(input.plot)
  const n = input.plot.length
  const widest = fr.reduce((a, b) => (b.widthM > a.widthM ? b : a))
  for (const f of fr) {
    if (f === widest || f.widthM === widest.widthM) continue
    if (sharesVertex(n, f.edge, widest.edge)) return { roads: [widest], note: 'heightFromWiderRoad', cornerNarrowEdge: f.edge }
    const ea = es[f.edge]
    const eb = es[widest.edge]
    const gap = Math.abs(dot(sub(ea.a, eb.a), eb.outward))
    if (dot(ea.dir, eb.dir) < -0.9 && gap <= OPPOSITE_ROADS_MAX_GAP_M) return { roads: [widest], note: 'heightFromWiderRoad' }
  }
  return { roads: fr, note: 'heightFromAllRoads' }
}

/** Distance from p, measured into the plot, to the far side of the road on edge e. */
const distanceToFarSide = (p: Vec, e: Edge, widthM: number) => dot(sub(p, e.a), scale(e.outward, -1)) + widthM

/** Highest point allowed at p: the 2:1 plane(s) and any overlay height cap. */
export function heightLimitAt(input: SiteInput, control: HeightControl, p: Vec): number {
  const es = edges(input.plot)
  let h = Infinity
  for (const f of control.roads) h = Math.min(h, HEIGHT_PLANE_RATIO * distanceToFarSide(p, es[f.edge], f.widthM))
  for (const cap of input.heightCaps) h = Math.min(h, cap.maxHeightM)
  return Math.max(0, h)
}

/** Lowest height limit over a convex footprint (masses are rectangles). */
export function heightLimitOver(input: SiteInput, control: HeightControl, ring: Ring): number {
  // A minimum of linear planes and constants has its minimum over a convex shape at a vertex
  return Math.min(...ring.map((p) => heightLimitAt(input, control, p)))
}
