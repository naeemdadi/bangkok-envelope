import type { FrontageOverride } from '../data/plotSite'
import type { LngLat } from '../geo/types'
import { DEFAULT_DETAILS } from '../rules/program'
import { DETAIL_LIMITS, ROAD_WIDTH_LIMIT, clamp } from './limits'
import { BUILDING_TYPES } from '../rules/types'
import type { BuildingType, TypeDetails } from '../rules/types'

export type View = 'envelope' | 'A' | 'B' | 'C'

export interface AppState {
  area: number
  plot: LngLat[] | null
  type: BuildingType
  details: TypeDetails
  overrides: Record<number, FrontageOverride>
  view: View
}

/** Default area: the largest ย.10 area, Sukhumvit between Asok and Thong Lo. */
export const DEFAULT_AREA = 11

export const initialState = (): AppState => ({
  area: DEFAULT_AREA, plot: null, type: 'condo', details: { ...DEFAULT_DETAILS.condo }, overrides: {}, view: 'envelope',
})

const flag = (b: boolean | undefined) => (b ? '1' : '0')

/** Compact, readable hash: a=11&t=condo&p=lon,lat;lon,lat&f=0:1:20:1:0&d=45,0.75,0,0&v=A */
export function encodeState(s: AppState): string {
  const q = new URLSearchParams({ a: String(s.area), t: s.type, v: s.view })
  if (s.plot) q.set('p', s.plot.map(([x, y]) => `${x.toFixed(7)},${y.toFixed(7)}`).join(';'))
  const f = Object.entries(s.overrides).map(([i, o]) => [i, flag(o.enabled), o.widthM ?? '', flag(o.widthConfirmed), flag(o.onwardConfirmed)].join(':'))
  if (f.length) q.set('f', f.join(';'))
  const d = s.details
  q.set('d', [d.unitSizeM2, d.netToGross, d.lobbyShare, flag(d.everydayGoods)].join(','))
  return q.toString()
}

export function decodeState(hash: string): AppState {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  const s = initialState()
  const area = Number(q.get('a') ?? NaN)
  if (Number.isInteger(area) && area >= 0) s.area = area
  const type = q.get('t') as BuildingType
  if (BUILDING_TYPES.includes(type)) {
    s.type = type
    s.details = { ...DEFAULT_DETAILS[type] }
  }
  const view = q.get('v') as View
  if (['envelope', 'A', 'B', 'C'].includes(view)) s.view = view
  const plot = q.get('p')?.split(';').map((pt) => pt.split(',').map(Number) as LngLat)
  if (plot && plot.length >= 3 && plot.every((p) => p.length === 2 && p.every(Number.isFinite))) s.plot = plot
  for (const part of q.get('f')?.split(';') ?? []) {
    const [i, enabled, width, confirmed, onward] = part.split(':')
    const idx = Number(i)
    if (!Number.isInteger(idx)) continue
    const w = Number(width)
    s.overrides[idx] = {
      enabled: enabled === '1', widthM: width && Number.isFinite(w) ? clamp(w, ROAD_WIDTH_LIMIT) : undefined,
      widthConfirmed: confirmed === '1', onwardConfirmed: onward === '1',
    }
  }
  const d = q.get('d')?.split(',')
  if (d?.length === 4 && d.slice(0, 3).every((v) => Number.isFinite(Number(v)))) {
    const noUnits = s.type === 'office' || s.type === 'retail'
    s.details = {
      unitSizeM2: noUnits ? 0 : clamp(Number(d[0]), DETAIL_LIMITS.unitSizeM2),
      netToGross: clamp(Number(d[1]), DETAIL_LIMITS.netToGross),
      lobbyShare: clamp(Number(d[2]), DETAIL_LIMITS.lobbyShare),
      everydayGoods: d[3] === '1',
    }
  }
  return s
}
