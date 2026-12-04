import type { Ring } from '../geo/types'
import { DEFAULT_DETAILS } from '../rules/program'
import type { BuildingType, Frontage, SiteInput } from '../rules/types'

/** Rectangle `along` metres on the road (edge 0, y = 0) and `deep` metres into the plot, counter-clockwise. */
export const rectPlot = (along: number, deep: number): Ring => [[0, 0], [along, 0], [along, deep], [0, deep]]

export const road = (edge: number, widthM: number, extra: Partial<Frontage> = {}): Frontage => ({
  edge, widthM, widthConfirmed: true, onwardConfirmed: true, ...extra,
})

export function siteInput(overrides: Partial<SiteInput> & { type?: BuildingType } = {}): SiteInput {
  const type = overrides.type ?? 'condo'
  return {
    plot: rectPlot(60, 40),
    inZone: true,
    nearZoneEdge: false,
    frontages: [road(0, 20)],
    type,
    details: { ...DEFAULT_DETAILS[type] },
    station: null,
    heightCaps: [],
    materialsNote: false,
    plannedReserves: [],
    ...overrides,
  }
}
