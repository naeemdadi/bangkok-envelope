import type { Ring, Vec } from '../geo/types'

export type BuildingType = 'condo' | 'apartment' | 'hotel' | 'office' | 'retail'
export const BUILDING_TYPES: BuildingType[] = ['condo', 'apartment', 'hotel', 'office', 'retail']

export interface TypeDetails {
  /** Condo and apartment average unit, hotel average key (m², net). */
  unitSizeM2: number
  /** Net (sellable, lettable or operating) area over gross floor area. */
  netToGross: number
  /** Hotel lobby share of gross floor area. */
  lobbyShare: number
  /** Retail only: store sells many kinds of everyday goods (BMA 2548 applies). */
  everydayGoods: boolean
}

export interface RoadBandOverlay {
  id: string
  maxHeightM: number
  maxFloorAreaM2: number
  confidence: 'confirmed' | 'probable'
}

export interface Frontage {
  /** Index of the plot edge (edge i runs from vertex i to vertex i + 1). */
  edge: number
  /** Public road right-of-way width in metres. */
  widthM: number
  /** The user confirmed the width (otherwise it is an estimate). */
  widthConfirmed: boolean
  /** The user confirmed the onward road connections that BCP 36 and MR 33 clause 2 need. */
  onwardConfirmed: boolean
  /** 15 m road band ordinance on this road, if any. */
  band?: RoadBandOverlay
}

export interface HeightCap {
  id: string
  maxHeightM: number
  /** True when the plot is only partly inside the cap; the cap is still applied to the whole plot. */
  partial: boolean
}

export interface SiteInput {
  /** Plot outline in local metres, counter-clockwise. */
  plot: Ring
  inZone: boolean
  nearZoneEdge: boolean
  frontages: Frontage[]
  type: BuildingType
  details: TypeDetails
  /** Shortest distance from the plot to a BTS, MRT or ARL platform (or station point). */
  station: { distanceM: number; name: string; fromPlatform: boolean } | null
  heightCaps: HeightCap[]
  materialsNote: boolean
  /** Planned road reserves (BCP 45) as polygons in local metres. */
  plannedReserves: Ring[]
}

export type CheckStatus = 'pass' | 'fail' | 'confirm' | 'warn' | 'info'

export interface Check {
  id: CheckId
  status: CheckStatus
  /** Computed value and its limit, in the unit named. */
  value?: number
  limit?: number
  unit?: 'm' | 'm2' | 'ratio' | 'spaces' | 'rooms' | 'share'
  clause: string
  /** Key into the copy module for an extra note. */
  note?: NoteId
}

export type CheckId =
  | 'zone' | 'use' | 'roadTier' | 'far' | 'planOpen' | 'planted' | 'lawOpenPlot' | 'lawOpenFloor'
  | 'roadSetback' | 'frontSpace' | 'heightPlane' | 'cornerLength' | 'boundary' | 'mr33Access'
  | 'fireLane' | 'mr33Far' | 'parking' | 'carParkAccess' | 'plannedRoad' | 'roadBand' | 'heightCap'
  | 'materials' | 'retailOrdinance'

export type NoteId =
  | 'nearZoneEdge' | 'stationPoint' | 'useCapped' | 'useNotLimited' | 'onwardUnconfirmed' | 'depthBeyondTier'
  | 'widthEstimated' | 'fireLaneByConstruction' | 'mr33NeverBinds' | 'parkingAssumption' | 'basementInPlanted'
  | 'reserveExcluded' | 'bandKeptClear' | 'bandProbable' | 'capWholePlot' | 'materialsRule' | 'retailOff'
  | 'retailUnchecked' | 'retailBelowThreshold' | 'frontSpaceExempt' | 'heightFromWiderRoad' | 'heightFromAllRoads' | 'noFrontage'

export interface Mass {
  /** Footprint in local metres. */
  ring: Ring
  base: number
  top: number
  floors: number
  use: 'podium' | 'tower' | 'block' | 'parking'
}

/** The rule or assumption that stopped a design from growing further. */
export type LimitReason = 'heightPlane' | 'slenderness' | 'underHighRise' | 'underExtraLarge' | 'mr33Total' | 'far' | 'useLimit' | 'parking'

export interface Design {
  id: 'A' | 'B' | 'C'
  /** Massing scheme; A and B switch to low-rise schemes where a high-rise can't stand. */
  kind: 'podiumSlab' | 'pointTower' | 'lowBar' | 'lowBlock' | 'belowHighRise'
  /** Empty when the design doesn't fit; `reason` says why. */
  masses: Mass[]
  reason?: 'noBuildable' | 'noFrontage' | 'tooSmall'
  /** Floor area counted for FAR: every floor, basements and parking included (BCP 4). */
  gfaM2: number
  /** Floor area of the use itself, without parking. */
  usableM2: number
  netM2: number
  units: number
  heightM: number
  floors: number
  coverageM2: number
  openM2: number
  plantedM2: number
  basementLevels: number
  parkingRequired: number
  parkingProvided: number
  mr33: boolean
  /** Floor area was reduced to keep a use limit (BCP 17 or BMA 2548). */
  capped: boolean
  limitedBy?: LimitReason
  checks: Check[]
}

export type { Ring, Vec }
