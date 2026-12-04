import { localFrame } from '../geo/frame'
import type { LocalFrame } from '../geo/frame'
import {
  bbox, distanceToSegment, dot, edges, intersection, multiArea, pointInRing, segmentBand, signedArea,
} from '../geo/polygon'
import type { LngLat, Ring, Vec } from '../geo/types'
import { ZONE_CODE, ZONE_EDGE_WARNING_M } from '../rules/constants'
import type { BuildingType, Frontage, HeightCap, SiteInput, TypeDetails } from '../rules/types'
import { linesOf, polygonsOf } from './siteData'
import type { Feature, SiteData } from './siteData'

// Right-of-way guesses by OSM road class; always shown as "estimated" until the user confirms
const WIDTH_BY_CLASS_M: Record<string, number> = {
  trunk: 40, primary: 30, secondary: 20, tertiary: 12, residential: 8, unclassified: 8, living_street: 6,
  service: 6, track: 4, unknown: 6,
}
const NOT_FRONTAGE = new Set(['motorway', 'pedestrian', 'footway', 'steps', 'path', 'cycleway'])
const PARALLEL_COS = Math.cos((30 * Math.PI) / 180)
const ROAD_MATCH_SLACK_M = 10
const SEARCH_MARGIN_DEG = 0.003
const STATION_SEARCH_DEG = 0.02

export interface RoadMatch {
  name: string | null
  roadClass: string
  widthM: number
  source: 'planned' | 'class'
  planned?: string
}

export interface EdgeInfo {
  index: number
  lengthM: number
  road: RoadMatch | null
  bandId?: string
}

export interface FrontageOverride {
  enabled: boolean
  widthM?: number
  widthConfirmed?: boolean
  onwardConfirmed?: boolean
}

export interface PlotAnalysis {
  frame: LocalFrame
  /** Plot in lon/lat, reordered counter-clockwise so edge indices match `input`. */
  plot: LngLat[]
  zone: string | null
  area: number | null
  edges: EdgeInfo[]
  input: SiteInput
}

type Box = [number, number, number, number]
const boxCache = new WeakMap<object, Box>()
function geoBox(f: Feature<unknown>): Box {
  if (!boxCache.has(f)) boxCache.set(f, bbox(linesOf(f.geometry).flat()) as Box)
  return boxCache.get(f)!
}
const overlaps = (a: Box, b: Box, margin = 0) =>
  a[0] - margin <= b[2] && a[2] + margin >= b[0] && a[1] - margin <= b[3] && a[3] + margin >= b[1]

/** Distance from point to the nearest segment of any line in the list. */
const distanceToLines = (p: Vec, lines: Ring[]) =>
  Math.min(...lines.flatMap((l) => (l.length === 1 ? [Math.hypot(p[0] - l[0][0], p[1] - l[0][1])] : l.slice(1).map((q, i) => distanceToSegment(p, l[i], q)))))

/** The road along an edge: parallel within 30° and close enough for its width. */
function matchRoad(e: ReturnType<typeof edges>[number], lines: Ring[], widthM: number): number | null {
  const mid: Vec = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]
  let best: number | null = null
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const d = [line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]] as Vec
      const len = Math.hypot(...d)
      if (len < 1 || Math.abs(dot([d[0] / len, d[1] / len], e.dir)) < PARALLEL_COS) continue
      const dist = distanceToSegment(mid, line[i - 1], line[i])
      if (dist <= widthM / 2 + ROAD_MATCH_SLACK_M && (best === null || dist < best)) best = dist
    }
  }
  return best
}

function localRings(f: Feature<unknown>, frame: LocalFrame): Ring[] {
  return polygonsOf(f.geometry).map((poly) => poly[0].map(frame.toLocal))
}

export function analysePlot(
  plotLngLat: LngLat[], data: SiteData, type: BuildingType, details: TypeDetails,
  overrides: Record<number, FrontageOverride>,
): PlotAnalysis {
  const centre: LngLat = [
    plotLngLat.reduce((s, p) => s + p[0], 0) / plotLngLat.length,
    plotLngLat.reduce((s, p) => s + p[1], 0) / plotLngLat.length,
  ]
  const frame = localFrame(centre)
  let plot = plotLngLat
  let ring: Ring = plot.map(frame.toLocal)
  if (signedArea(ring) < 0) {
    plot = [...plot].reverse()
    ring = [...ring].reverse()
  }
  const plotBox = bbox(plot) as Box
  const es = edges(ring)

  // Zone at the plot centre, and whether any corner is in another zone or within 5 m of an edge
  let zone: string | null = null
  let area: number | null = null
  let nearEdge = false
  for (const f of data.zones.features) {
    if (!overlaps(geoBox(f), plotBox)) continue
    for (const r of localRings(f, frame)) {
      const inside = ring.map((p) => pointInRing(p, r))
      if (pointInRing([0, 0], r)) {
        zone = f.properties.zone
        area = f.properties.area ?? null
        if (inside.some((x) => !x) || ring.some((p) => distanceToLines(p, [[...r, r[0]]]) < ZONE_EDGE_WARNING_M)) nearEdge = true
      }
    }
  }

  const nearby = <P,>(features: Feature<P>[], margin = SEARCH_MARGIN_DEG) => features.filter((f) => overlaps(geoBox(f), plotBox, margin))
  const roads = nearby(data.roads.features).filter((f) => !NOT_FRONTAGE.has(f.properties.class))
  const planned = nearby(data.planned.features)
  const bands = data.overlays.features.filter((f) => f.properties.kind === 'road_band')

  const edgeInfo: EdgeInfo[] = es.map((e) => {
    let road: RoadMatch | null = null
    let bestDist = Infinity
    for (const f of roads) {
      const width = WIDTH_BY_CLASS_M[f.properties.class] ?? WIDTH_BY_CLASS_M.unknown
      const d = matchRoad(e, linesOf(f.geometry).map((l) => l.map(frame.toLocal)), width)
      if (d !== null && d - width / 2 < bestDist) {
        bestDist = d - width / 2
        road = { name: f.properties.name, roadClass: f.properties.class, widthM: width, source: 'class' }
      }
    }
    for (const f of planned) {
      const d = matchRoad(e, linesOf(f.geometry).map((l) => l.map(frame.toLocal)), f.properties.widthM)
      if (d !== null) road = { name: road?.name ?? null, roadClass: road?.roadClass ?? 'planned', widthM: f.properties.widthM, source: 'planned', planned: f.properties.name }
    }
    const mid: Vec = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]
    const band = bands.find((f) => localRings(f, frame).some((r) => pointInRing(mid, r)))
    return { index: e.index, lengthM: e.length, road, bandId: band?.properties.id }
  })

  const frontages: Frontage[] = edgeInfo.flatMap((info) => {
    const o = overrides[info.index]
    if (!(o?.enabled ?? info.road !== null)) return []
    const band = bands.find((f) => f.properties.id === info.bandId)?.properties
    return [{
      edge: info.index,
      widthM: o?.widthM ?? info.road?.widthM ?? WIDTH_BY_CLASS_M.residential,
      widthConfirmed: o?.widthConfirmed ?? false,
      onwardConfirmed: o?.onwardConfirmed ?? false,
      band: band && band.kind === 'road_band'
        ? { id: band.id, maxHeightM: band.max_height_m, maxFloorAreaM2: band.max_floor_area_m2, confidence: band.confidence }
        : undefined,
    }]
  })

  // Planned road reserves: each planned centreline segment widened to half its right-of-way, where it touches the plot
  const plannedReserves: Ring[] = planned.flatMap((f) =>
    linesOf(f.geometry).flatMap((l) => l.slice(1).map((q, i) => segmentBand(frame.toLocal(l[i]), frame.toLocal(q), f.properties.widthM / 2))),
  ).filter((r) => multiArea(intersection([[ring]], [[r]])) > 1)

  const heightCaps: HeightCap[] = []
  let materialsNote = false
  for (const f of data.overlays.features) {
    const p = f.properties
    if (p.kind === 'road_band' || !overlaps(geoBox(f), plotBox)) continue
    for (const r of localRings(f, frame)) {
      if (multiArea(intersection([[ring]], [[r]])) <= 0) continue
      if (p.kind === 'note') materialsNote = true
      else heightCaps.push({ id: p.id, maxHeightM: p.max_height_m, partial: !ring.every((q) => pointInRing(q, r)) })
    }
  }

  return {
    frame, plot, zone, area, edges: edgeInfo,
    input: {
      plot: ring, inZone: zone === ZONE_CODE, nearZoneEdge: nearEdge, frontages, type, details,
      station: nearestStation(ring, data, frame, plotBox), heightCaps, materialsNote, plannedReserves,
    },
  }
}

/** Distance from a point, line or outline to a plot ring; 0 when it reaches inside. */
function lineToRing(line: Ring, ring: Ring): number {
  if (line.some((p) => pointInRing(p, ring))) return 0
  const closedRing = [...ring, ring[0]]
  const fromLine = Math.min(...line.map((p) => distanceToLines(p, [closedRing])))
  return line.length < 2 ? fromLine : Math.min(fromLine, ...ring.map((p) => distanceToLines(p, [line])))
}

/** Closest mass-transit platform (or station point where no platform is mapped). */
function nearestStation(ring: Ring, data: SiteData, frame: LocalFrame, plotBox: Box): SiteInput['station'] {
  const near = data.transit.features.filter((f) => overlaps(geoBox(f), plotBox, STATION_SEARCH_DEG))
  const withPlatform = new Set(near.filter((f) => f.properties.kind === 'platform').map((f) => f.properties.name))
  let best: SiteInput['station'] = null
  for (const f of near) {
    const p = f.properties
    if (p.kind === 'station' && withPlatform.has(p.name)) continue
    const d = Math.min(...linesOf(f.geometry).map((l) => lineToRing(l.map(frame.toLocal), ring)))
    if (!best || d < best.distanceM) best = { distanceM: d, name: p.name_en ?? p.name ?? '', fromPlatform: p.kind === 'platform' }
  }
  return best
}
