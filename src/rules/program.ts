import { edges } from '../geo/polygon'
import {
  HOTEL_FIRST_ROOMS, HOTEL_FIRST_SPACES, HOTEL_LOBBY_M2_PER_SPACE, HOTEL_ROOMS_LIMIT, HOTEL_ROOMS_PER_SPACE_ABOVE_100,
  HOTEL_ROOMS_PER_SPACE_TO_100, LARGE_BUILDING_M2_PER_SPACE, OFFICE_M2_PER_SPACE, OFFICE_OPERATING_LIMIT_M2,
  RETAIL_M2_PER_SPACE, RETAIL_OPERATING_TIERS_M2, RETAIL_ORDINANCE, ROAD_TIERS, STATION_RADIUS_M,
  UNIT_PER_SPACE_MIN_SIZE_M2,
} from './constants'
import type { BuildingType, Frontage, SiteInput, TypeDetails } from './types'

export const FLOOR_HEIGHT_M: Record<BuildingType, number> = {
  condo: 3,
  apartment: 3,
  hotel: 3.2,
  office: 4,
  retail: 4.5,
}

export const RESIDENTIAL: Record<BuildingType, boolean> = {
  condo: true,
  apartment: true,
  hotel: false,
  office: false,
  retail: false,
}

export const DEFAULT_DETAILS: Record<BuildingType, TypeDetails> = {
  condo: { unitSizeM2: 45, netToGross: 0.75, lobbyShare: 0, everydayGoods: false },
  apartment: { unitSizeM2: 35, netToGross: 0.75, lobbyShare: 0, everydayGoods: false },
  hotel: { unitSizeM2: 40, netToGross: 0.65, lobbyShare: 0.05, everydayGoods: false },
  office: { unitSizeM2: 0, netToGross: 0.75, lobbyShare: 0, everydayGoods: false },
  retail: { unitSizeM2: 0, netToGross: 0.7, lobbyShare: 0, everydayGoods: false },
}

/** Units, rooms or keys in a given net area (0 for office and retail). */
export const unitCount = (type: BuildingType, netM2: number, d: TypeDetails) =>
  d.unitSizeM2 > 0 && type !== 'office' && type !== 'retail' ? Math.floor(netM2 / d.unitSizeM2) : 0

/** Car spaces required: the larger of MR 7, BMA 84 and the large-building floor (1 per 120 m²). */
export function parkingRequired(type: BuildingType, gfaM2: number, d: TypeDetails): number {
  const net = gfaM2 * d.netToGross
  const units = unitCount(type, net, d)
  const floor = Math.ceil(gfaM2 / LARGE_BUILDING_M2_PER_SPACE)
  switch (type) {
    case 'condo':
    case 'apartment':
      return Math.max(d.unitSizeM2 >= UNIT_PER_SPACE_MIN_SIZE_M2 ? units : 0, floor)
    case 'hotel': {
      const bma =
        (units > 0 ? HOTEL_FIRST_SPACES : 0) +
        Math.ceil(Math.max(0, Math.min(units, 100) - HOTEL_FIRST_ROOMS) / HOTEL_ROOMS_PER_SPACE_TO_100) +
        Math.ceil(Math.max(0, units - 100) / HOTEL_ROOMS_PER_SPACE_ABOVE_100)
      const mr7 = Math.ceil((gfaM2 * d.lobbyShare) / HOTEL_LOBBY_M2_PER_SPACE)
      return Math.max(bma, mr7, floor)
    }
    case 'office':
      return Math.max(Math.ceil(net / OFFICE_M2_PER_SPACE), floor)
    case 'retail':
      return Math.max(Math.ceil(net / RETAIL_M2_PER_SPACE), floor)
  }
}

/** Frontage meeting a BCP 36 road tier: road at least `roadM` wide and an edge at least the tier's frontage long. */
export function tierFrontage(input: SiteInput, roadM: number): Frontage | undefined {
  const tier = ROAD_TIERS.find((t) => t.roadM >= roadM)!
  const es = edges(input.plot)
  return input.frontages.find((f) => f.widthM >= roadM && es[f.edge].length >= tier.frontageM)
}

export const nearStation = (input: SiteInput) => input.station !== null && input.station.distanceM <= STATION_RADIUS_M

export interface UseLimit {
  /** Largest gross floor area the use limit allows, or Infinity. */
  maxGfaM2: number
  /** The road tier relied on, when the limit was lifted by a road rather than a station. */
  viaRoadM?: number
}

/** Gross floor area the BCP 17 use limits (and BMA 2548 for everyday-goods retail) allow on this plot. */
export function limitForUse(input: SiteInput): UseLimit {
  const d = input.details
  const station = nearStation(input)
  const byRoad = (roadM: number) => (!station && tierFrontage(input, roadM) ? roadM : undefined)
  const free = (roadM: number): UseLimit => (station ? { maxGfaM2: Infinity } : { maxGfaM2: Infinity, viaRoadM: roadM })
  switch (input.type) {
    case 'condo':
    case 'apartment':
      return { maxGfaM2: Infinity }
    case 'hotel':
      if (station || byRoad(12)) return free(12)
      return { maxGfaM2: (HOTEL_ROOMS_LIMIT * d.unitSizeM2) / d.netToGross }
    case 'office':
      if (station || byRoad(12)) return free(12)
      return { maxGfaM2: OFFICE_OPERATING_LIMIT_M2 / d.netToGross }
    case 'retail': {
      if (d.everydayGoods) {
        const wideRoad = input.frontages.some((f) => f.widthM >= RETAIL_ORDINANCE.roadM)
        return { maxGfaM2: wideRoad ? RETAIL_ORDINANCE.maxAreaM2 : RETAIL_ORDINANCE.minAreaM2 - 1 }
      }
      const [low, high] = RETAIL_OPERATING_TIERS_M2
      if (station || byRoad(16)) return free(16)
      if (byRoad(12)) return { maxGfaM2: high / d.netToGross, viaRoadM: 12 }
      return { maxGfaM2: low / d.netToGross }
    }
  }
}
