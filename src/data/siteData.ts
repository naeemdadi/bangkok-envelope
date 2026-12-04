import type { LngLat } from '../geo/types'

type Geometry =
  | { type: 'Point'; coordinates: LngLat }
  | { type: 'LineString'; coordinates: LngLat[] }
  | { type: 'MultiLineString'; coordinates: LngLat[][] }
  | { type: 'Polygon'; coordinates: LngLat[][] }
  | { type: 'MultiPolygon'; coordinates: LngLat[][][] }

export interface Feature<P> {
  type: 'Feature'
  geometry: Geometry
  properties: P
}
export interface Collection<P> {
  type: 'FeatureCollection'
  features: Feature<P>[]
}

export interface AreaInfo {
  area: number
  centroid: LngLat
  bbox: [number, number, number, number]
  area_ha: number
  label_station: string | null
}
export type ZoneProps = { zone: string; area?: number }
export type RoadProps = { id: string; class: string; name: string | null }
export type PlannedRoadProps = { code: string; widthM: number; name: string }
export type TransitProps = { osm: string; kind: 'station' | 'platform'; name: string | null; name_en: string | null; network: string | null }
export type OverlayProps =
  | { id: string; kind: 'height_cap'; max_height_m: number; ordinance: string; confidence: string }
  | { id: string; kind: 'note'; ordinance: string; note: string; confidence: string }
  | { id: string; kind: 'road_band'; road: string; band_m: number; max_height_m: number; max_floor_area_m2: number; ordinance: string; confidence: 'confirmed' | 'probable' }
/** h: height in metres. s: source code (o OSM height, f OSM floors, g Google 2.5D, a GlobalBuildingAtlas, d default). */
export type BuildingProps = { h: number; s: 'o' | 'f' | 'g' | 'a' | 'd'; i?: number }

export interface SiteData {
  areas: AreaInfo[]
  zones: Collection<ZoneProps>
  roads: Collection<RoadProps>
  planned: Collection<PlannedRoadProps>
  transit: Collection<TransitProps>
  overlays: Collection<OverlayProps>
}

const BASE = `${import.meta.env.BASE_URL}data/`

async function getJson<T>(name: string): Promise<T> {
  const res = await fetch(BASE + name)
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`)
  return res.json() as Promise<T>
}

export async function loadSiteData(): Promise<SiteData> {
  const [areas, zones, roads, planned, transit, overlays] = await Promise.all([
    getJson<AreaInfo[]>('areas.json'),
    getJson<Collection<ZoneProps>>('zones.geojson'),
    getJson<Collection<RoadProps>>('roads.geojson'),
    getJson<Collection<PlannedRoadProps>>('planned-roads.geojson'),
    getJson<Collection<TransitProps>>('transit.geojson'),
    getJson<Collection<OverlayProps>>('overlays.geojson'),
  ])
  return { areas, zones, roads, planned, transit, overlays }
}

const buildingCache = new Map<number, Promise<Collection<BuildingProps>>>()

/** Context buildings of one ย.10 area, each tagged with its index so the plot can hide the ones it replaces. */
export function loadBuildings(area: number): Promise<Collection<BuildingProps>> {
  if (!buildingCache.has(area)) {
    buildingCache.set(area, getJson<Collection<BuildingProps>>(`buildings/${area}.geojson`).then((c) => {
      c.features.forEach((f, i) => (f.properties.i = i))
      return c
    }))
  }
  return buildingCache.get(area)!
}

/** Polygons of a geometry as arrays of rings ([] for points and lines). */
export function polygonsOf(g: Geometry): LngLat[][][] {
  if (g.type === 'Polygon') return [g.coordinates]
  if (g.type === 'MultiPolygon') return g.coordinates
  return []
}

/** Line parts of a geometry, including polygon outlines. */
export function linesOf(g: Geometry): LngLat[][] {
  if (g.type === 'LineString') return [g.coordinates]
  if (g.type === 'MultiLineString') return g.coordinates
  if (g.type === 'Point') return [[g.coordinates]]
  return polygonsOf(g).flat()
}
