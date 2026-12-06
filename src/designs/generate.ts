import { buildableFootprint, heightControl, heightLimitOver } from '../envelope/envelope'
import type { HeightControl } from '../envelope/envelope'
import { edges, multiArea, polygonArea, scale, signedArea } from '../geo/polygon'
import { fitWish, maximalRectangles, rectRing } from '../geo/rectangles'
import type { FrameRect, RectWish, RoadFrame } from '../geo/rectangles'
import type { MultiPolygon } from '../geo/types'
import {
  EXTRA_LARGE_M2, FLOOR_OPEN_OTHER, FLOOR_OPEN_RESIDENTIAL, GROUND_FLOOR_M, HIGH_RISE_M, HOTEL_FLOOR_OPEN,
  MAX_BASEMENT_LEVELS, MAX_FAR, MAX_PODIUM_FLOORS, MIN_OSR, MR33_FRONTAGE_M, MR33_LARGE_THRESHOLD_M2, MR33_ROAD_LARGE_M, MR33_ROAD_M,
  PARKING_FLOOR_M, PARKING_M2_PER_SPACE,
  PLANTED_SHARE_OF_OPEN, PLOT_OPEN_OTHER, PLOT_OPEN_RESIDENTIAL,
} from '../rules/constants'
import { FLOOR_HEIGHT_M, RESIDENTIAL, parkingRequired, unitCount, limitForUse } from '../rules/program'
import type { UseLimit } from '../rules/program'
import type { Design, LimitReason, Mass, SiteInput } from '../rules/types'
import { designChecks } from './checks'

// Planning assumptions for the concept masses (not law)
const SLAB_DEPTH_M = { min: 12, max: 22 }
const SLAB_MAX_LENGTH_M = 60
const PODIUM_MIN_DEPTH_M = 15
const PODIUM_MAX_ASPECT = 4
const POINT_TOWER = { minSide: 18, maxSide: 45, maxAspect: 1.5, maxBasements: 5 }
const POINT_TOWER_PLATE_M2 = { condo: 900, apartment: 900, hotel: 1000, office: 1600, retail: 2500 }
const LOW_RISE_MAX_ASPECT = 4
const LOW_RISE_MIN_DEPTH_M = 8
const UNDER_LIMIT_M = 0.01
const AREA_EPS = 1e-6
const LOW_RISE_WIDTH_FACTORS = [1, 0.85, 0.7, 0.55, 0.4, 0.3, 0.2, 0.15]
const LOW_RISE_MIN_FLOORS = 3
const LOW_BAR = { minDepth: 12, maxDepth: 18, maxWidth: 80, maxAspect: 6 }
const LOW_BLOCK = { minSide: 15, maxSide: 40, maxAspect: 1.5, plateM2: 1600 }
// Tallest a mass may be per metre of its narrower side
const MAX_SLENDERNESS = 10

export interface DesignContext {
  input: SiteInput
  control: HeightControl
  frame: RoadFrame
  plotArea: number
  highFoot: MultiPolygon
  lowFoot: MultiPolygon
  limit: UseLimit
  /** Whether a high-rise can stand here at all; when not, A and B become low-rise schemes. */
  highRise: { ok: true } | { ok: false; why: 'road' | 'cap' }
}

/** MR 33 cl. 2 needs a 10 m road with 12 m of frontage, and no overlay may cap height below 23 m. */
function highRiseAllowed(input: SiteInput): DesignContext['highRise'] {
  const es = edges(input.plot)
  if (input.heightCaps.some((c) => c.maxHeightM < HIGH_RISE_M)) return { ok: false, why: 'cap' }
  if (!input.frontages.some((f) => f.widthM >= MR33_ROAD_M && es[f.edge].length >= MR33_FRONTAGE_M)) return { ok: false, why: 'road' }
  return { ok: true }
}

export function designContext(input: SiteInput): DesignContext | null {
  if (input.frontages.length === 0) return null
  const control = heightControl(input)
  const e = edges(input.plot)[control.roads[0].edge]
  return {
    input,
    control,
    frame: { origin: e.a, along: e.dir, inward: scale(e.outward, -1) },
    plotArea: polygonArea([input.plot]),
    highFoot: buildableFootprint(input, true),
    lowFoot: buildableFootprint(input, false),
    limit: limitForUse(input),
    highRise: highRiseAllowed(input),
  }
}

const slenderCap = (r: FrameRect) => MAX_SLENDERNESS * Math.min(r.u1 - r.u0, r.v1 - r.v0)

/** Ground coverage that leaves the open space every rule asks for at the given floor area. */
function coverageCap(ctx: DesignContext, totalAreaM2: number): number {
  const { plotArea, input } = ctx
  const residential = RESIDENTIAL[input.type]
  const plotShare = residential ? PLOT_OPEN_RESIDENTIAL : PLOT_OPEN_OTHER
  const floorShare = residential ? FLOOR_OPEN_RESIDENTIAL : Math.max(FLOOR_OPEN_OTHER, HOTEL_FLOOR_OPEN)
  const open = Math.max(MIN_OSR * totalAreaM2, plotShare * plotArea)
  // The ground floor is usually the largest, so open >= share x coverage too
  return Math.min(plotArea - open, plotArea / (1 + floorShare))
}

/** Basement area: inside the footprint and leaving enough ground for the planted half of the open space. */
const basementArea = (ctx: DesignContext, foot: MultiPolygon) =>
  Math.max(0, Math.min(multiArea(foot), ctx.plotArea * (1 - PLANTED_SHARE_OF_OPEN * MIN_OSR * MAX_FAR)))

function bestRect(foot: MultiPolygon, frame: RoadFrame, wish: RectWish, score: (r: FrameRect) => number) {
  let best: FrameRect | null = null
  for (const candidate of maximalRectangles(foot, frame)) {
    const r = fitWish(candidate, wish)
    if (r && (!best || score(r) > score(best))) best = r
  }
  return best
}

const area = (r: FrameRect) => (r.u1 - r.u0) * (r.v1 - r.v0)

/** Without an 18 m road, MR 33 clause 2 holds a high-rise or extra-large building to 30,000 m². */
function mr33TotalCap(ctx: DesignContext): number {
  const es = edges(ctx.input.plot)
  const wide = ctx.input.frontages.some((f) => f.widthM >= MR33_ROAD_LARGE_M && es[f.edge].length >= MR33_FRONTAGE_M)
  return wide ? Infinity : MR33_LARGE_THRESHOLD_M2
}

const narrowed = (r: FrameRect, factor: number): FrameRect => {
  const mid = (r.u0 + r.u1) / 2
  const half = ((r.u1 - r.u0) * factor) / 2
  return { ...r, u0: mid - half, u1: mid + half }
}

/** When a use limit is smaller than one floor plate, narrow the ground mass to fit it and drop the tower. */
function shrinkToUseLimit(s: Stack, maxGfaM2: number): Stack {
  if (area(s.base) <= maxGfaM2) return s
  return { ...s, tower: undefined, base: narrowed(s.base, maxGfaM2 / area(s.base)) }
}

interface Stack {
  /** Ground-level mass (podium or the building itself). */
  base: FrameRect
  /** Tower above a podium, if any. */
  tower?: FrameRect
  podium: boolean
  maxBasements: number
  basementM2: number
  /** Height ceiling for the top of the building (the tower when there is one). */
  maxTopM: number
  heightReason: LimitReason
  /** Height ceiling over the podium footprint. */
  podiumMaxTopM: number
  /** Total floor area cap: 30,000 m² without an 18 m road (MR 33), under 10,000 m² for C. */
  maxTotalM2: number
  totalReason: LimitReason
}

interface Sized {
  masses: Mass[]
  usable: number
  total: number
  levels: number
  /** Footprint of one basement level, used for the planted-ground estimate. */
  basementPlate: number
  provided: number
  required: number
  floors: number
  top: number
  capped: boolean
  limitedBy: LimitReason
}

/** Most floors that fit the height, FAR, use limit and parking, trying from the tallest down. */
function sizeStack(ctx: DesignContext, stack: Stack): Sized | null {
  const { input, frame, plotArea } = ctx
  const s = shrinkToUseLimit(stack, ctx.limit.maxGfaM2)
  const fh = FLOOR_HEIGHT_M[input.type]
  const farCap = MAX_FAR * plotArea
  const baseArea = area(s.base)
  const towerArea = s.tower ? area(s.tower) : 0
  const perBasement = Math.floor(s.basementM2 / PARKING_M2_PER_SPACE)
  const perPodium = Math.floor(baseArea / PARKING_M2_PER_SPACE)
  const maxFloors = Math.max(0, Math.floor((s.maxTopM - GROUND_FLOOR_M) / Math.min(fh, PARKING_FLOOR_M)) + 1)
  let capped = false
  // Why the next floor up was refused; if none was, the height ceiling stopped it
  let refused: LimitReason | null = null

  const topFloors = s.podium && !s.tower ? 0 : maxFloors
  for (let n = topFloors; n >= (s.podium ? 0 : 1); n--) {
    const usable = s.podium ? baseArea + towerArea * n : baseArea * n
    if (usable > ctx.limit.maxGfaM2 + AREA_EPS) {
      capped = true
      refused = 'useLimit'
      continue
    }
    const required = parkingRequired(input.type, usable, input.details)
    // Basements take parking first and are only as big as the spaces they hold
    const basementSpaces = Math.min(required, s.maxBasements * perBasement)
    const levels = perBasement > 0 ? Math.ceil(basementSpaces / perBasement) : 0
    const basementFloorArea = basementSpaces * PARKING_M2_PER_SPACE
    const remaining = required - basementSpaces
    const parkingFloors = remaining === 0 ? 0 : s.podium && perPodium > 0 ? Math.ceil(remaining / perPodium) : Infinity
    if (parkingFloors > (s.podium ? MAX_PODIUM_FLOORS - 1 : 0)) {
      refused = 'parking'
      continue
    }
    const total = usable + basementFloorArea + parkingFloors * baseArea
    if (total > farCap + AREA_EPS || total > s.maxTotalM2) {
      refused = s.maxTotalM2 < farCap ? s.totalReason : 'far'
      continue
    }

    const podiumTop = GROUND_FLOOR_M + parkingFloors * PARKING_FLOOR_M
    const top = s.podium ? podiumTop + n * fh : GROUND_FLOOR_M + (n - 1) * fh
    if (top > s.maxTopM || (s.podium && podiumTop > s.podiumMaxTopM)) {
      refused = s.heightReason
      continue
    }
    const masses: Mass[] = []
    if (s.podium) {
      masses.push({ ring: rectRing(frame, s.base), base: 0, top: podiumTop, floors: 1 + parkingFloors, use: 'podium' })
      if (s.tower && n > 0) masses.push({ ring: rectRing(frame, s.tower), base: podiumTop, top, floors: n, use: 'tower' })
    } else {
      masses.push({ ring: rectRing(frame, s.base), base: 0, top, floors: n, use: 'block' })
    }
    return {
      masses, usable, total, levels, required, capped, limitedBy: refused ?? s.heightReason,
      basementPlate: levels > 0 ? basementFloorArea / levels : 0,
      provided: basementSpaces + parkingFloors * perPodium,
      floors: s.podium ? 1 + parkingFloors + n : n,
      top: s.podium && n === 0 ? podiumTop : top,
    }
  }
  return null
}

function finish(ctx: DesignContext, id: Design['id'], kind: Design['kind'], s: Stack, sized: Sized | null): Design {
  // MR 33 binds only what ends up high-rise (23 m+) or extra-large (10,000 m²+)
  const mr33 = !!sized && (sized.top >= HIGH_RISE_M || sized.total >= EXTRA_LARGE_M2)
  const empty: Design = {
    id, kind, masses: [], reason: s.base === NO_RECT ? 'noBuildable' : 'tooSmall', gfaM2: 0, usableM2: 0, netM2: 0, units: 0, heightM: 0, floors: 0, coverageM2: 0,
    openM2: ctx.plotArea, plantedM2: ctx.plotArea, basementLevels: 0, parkingRequired: 0, parkingProvided: 0,
    mr33, capped: false, checks: [],
  }
  if (!sized) return empty
  const { input, plotArea } = ctx
  const coverage = Math.abs(signedArea(sized.masses[0].ring))
  const basementOutside = Math.max(0, sized.basementPlate - coverage)
  const net = sized.usable * input.details.netToGross
  const design: Design = {
    id, kind, masses: sized.masses, gfaM2: sized.total, usableM2: sized.usable, netM2: net, units: unitCount(input.type, net, input.details),
    heightM: sized.top, floors: sized.floors, coverageM2: coverage, openM2: plotArea - coverage,
    plantedM2: Math.max(0, plotArea - coverage - basementOutside), basementLevels: sized.levels,
    parkingRequired: sized.required, parkingProvided: sized.provided, mr33, capped: sized.capped, limitedBy: sized.limitedBy, checks: [],
  }
  design.checks = designChecks(ctx, design)
  return design
}

/** The lower of the height plane (with any overlay cap) and the slenderness assumption, with which one it was. */
function ceiling(ctx: DesignContext, r: FrameRect): { maxTopM: number; heightReason: LimitReason } {
  const plane = heightLimitOver(ctx.input, ctx.control, rectRing(ctx.frame, r))
  const slender = slenderCap(r)
  return slender < plane ? { maxTopM: slender, heightReason: 'slenderness' } : { maxTopM: plane, heightReason: 'heightPlane' }
}

/** A: podium filling the high-rise footprint, slab tower along the road at the back of it. */
export function podiumAndSlab(ctx: DesignContext): Design {
  const totalGuess = Math.min(MAX_FAR * ctx.plotArea, ctx.limit.maxGfaM2 * 1.3)
  const podium = bestRect(ctx.highFoot, ctx.frame, {
    minDepth: PODIUM_MIN_DEPTH_M, maxDepth: Infinity, maxWidth: Infinity,
    maxArea: coverageCap(ctx, totalGuess), maxAspect: PODIUM_MAX_ASPECT, far: false,
  }, area)
  if (!podium) return finish(ctx, 'A', 'podiumSlab', emptyStack(), null)
  const depth = Math.min(SLAB_DEPTH_M.max, podium.v1 - podium.v0)
  const width = Math.min(SLAB_MAX_LENGTH_M, podium.u1 - podium.u0)
  const mid = (podium.u0 + podium.u1) / 2
  const tower = depth >= SLAB_DEPTH_M.min ? { u0: mid - width / 2, u1: mid + width / 2, v0: podium.v1 - depth, v1: podium.v1 } : undefined
  const s: Stack = {
    base: podium, tower, podium: true, maxBasements: MAX_BASEMENT_LEVELS, basementM2: basementArea(ctx, ctx.highFoot),
    ...ceiling(ctx, tower ?? podium),
    podiumMaxTopM: heightLimitOver(ctx.input, ctx.control, rectRing(ctx.frame, podium)),
    maxTotalM2: mr33TotalCap(ctx), totalReason: 'mr33Total',
  }
  return finish(ctx, 'A', 'podiumSlab', s, sizeStack(ctx, s))
}

/** B: compact point tower with no podium, pushed as far from the controlling road as it fits. */
export function pointTower(ctx: DesignContext): Design {
  const plate = POINT_TOWER_PLATE_M2[ctx.input.type]
  const tower = bestRect(ctx.highFoot, ctx.frame, {
    minDepth: POINT_TOWER.minSide, maxDepth: POINT_TOWER.maxSide, maxWidth: POINT_TOWER.maxSide,
    maxArea: Math.min(plate, coverageCap(ctx, MAX_FAR * ctx.plotArea)), maxAspect: POINT_TOWER.maxAspect, far: true,
  }, (r) => Math.min(area(r), plate) + r.v1 / 1000)
  if (!tower) return finish(ctx, 'B', 'pointTower', emptyStack(), null)
  const s: Stack = {
    base: tower, podium: false, maxBasements: POINT_TOWER.maxBasements, basementM2: basementArea(ctx, ctx.highFoot),
    ...ceiling(ctx, tower),
    podiumMaxTopM: 0, maxTotalM2: mr33TotalCap(ctx), totalReason: 'mr33Total',
  }
  return finish(ctx, 'B', 'pointTower', s, sizeStack(ctx, s))
}

function lowCeiling(ctx: DesignContext, r: FrameRect): { maxTopM: number; heightReason: LimitReason } {
  const plane = heightLimitOver(ctx.input, ctx.control, rectRing(ctx.frame, r))
  const under = HIGH_RISE_M - UNDER_LIMIT_M
  return plane < under ? { maxTopM: plane, heightReason: 'heightPlane' } : { maxTopM: under, heightReason: 'underHighRise' }
}

/** A low-rise mass (under 23 m and 10,000 m², so MR 33 doesn't apply), trying narrower versions of the best rectangle. */
function lowRise(ctx: DesignContext, id: Design['id'], kind: Design['kind'], wish: RectWish, score: (r: FrameRect) => number): Design {
  const block = bestRect(ctx.lowFoot, ctx.frame, wish, score)
  if (!block) return finish(ctx, id, kind, emptyStack(), null)
  // A smaller footprint can go higher before hitting 10,000 m²; prefer 3+ storeys over a sprawling slab
  let best: { s: Stack; sized: Sized } | null = null
  const better = (a: Sized, b: Sized) => {
    const tall = (x: Sized) => x.floors >= LOW_RISE_MIN_FLOORS
    return tall(a) !== tall(b) ? tall(a) : a.usable > b.usable
  }
  for (const factor of LOW_RISE_WIDTH_FACTORS) {
    const base = narrowed(block, factor)
    if (base.u1 - base.u0 < LOW_RISE_MIN_DEPTH_M) break
    const s: Stack = {
      base, podium: false, maxBasements: MAX_BASEMENT_LEVELS, basementM2: basementArea(ctx, ctx.lowFoot),
      ...lowCeiling(ctx, base),
      podiumMaxTopM: 0, maxTotalM2: EXTRA_LARGE_M2 - UNDER_LIMIT_M, totalReason: 'underExtraLarge',
    }
    const sized = sizeStack(ctx, s)
    if (sized && (!best || better(sized, best.sized))) best = { s, sized }
  }
  return best ? finish(ctx, id, kind, best.s, best.sized) : finish(ctx, id, kind, { ...emptyStack(), base: block }, null)
}

const lowCoverage = (ctx: DesignContext) => coverageCap(ctx, Math.min(EXTRA_LARGE_M2, MAX_FAR * ctx.plotArea))

/** C: the biggest low-rise block. */
export const belowHighRise = (ctx: DesignContext) => lowRise(ctx, 'C', 'belowHighRise', {
  minDepth: LOW_RISE_MIN_DEPTH_M, maxDepth: Infinity, maxWidth: Infinity,
  maxArea: lowCoverage(ctx), maxAspect: LOW_RISE_MAX_ASPECT, far: false,
}, area)

/** A when no high-rise is allowed: a bar along the road, deep enough for flats or rooms both sides of a corridor. */
const lowBar = (ctx: DesignContext) => lowRise(ctx, 'A', 'lowBar', {
  minDepth: LOW_BAR.minDepth, maxDepth: LOW_BAR.maxDepth, maxWidth: LOW_BAR.maxWidth,
  maxArea: lowCoverage(ctx), maxAspect: LOW_BAR.maxAspect, far: false,
}, (r) => r.u1 - r.u0)

/** B when no high-rise is allowed: a compact block at the back of the plot, away from the road. */
const lowBlock = (ctx: DesignContext) => lowRise(ctx, 'B', 'lowBlock', {
  minDepth: LOW_BLOCK.minSide, maxDepth: LOW_BLOCK.maxSide, maxWidth: LOW_BLOCK.maxSide,
  maxArea: Math.min(LOW_BLOCK.plateM2, lowCoverage(ctx)), maxAspect: LOW_BLOCK.maxAspect, far: true,
}, (r) => Math.min(area(r), LOW_BLOCK.plateM2) + r.v1 / 1000)

const NO_RECT: FrameRect = { u0: 0, u1: 0, v0: 0, v1: 0 }
const emptyStack = (): Stack => ({
  base: NO_RECT, podium: false, maxBasements: 0, basementM2: 0, maxTopM: 0, heightReason: 'heightPlane', podiumMaxTopM: 0,
  maxTotalM2: 0, totalReason: 'far',
})

export function generateDesigns(input: SiteInput): { ctx: DesignContext | null; designs: Design[] } {
  const ctx = designContext(input)
  if (!ctx) return { ctx, designs: [] }
  const designs = ctx.highRise.ok
    ? [podiumAndSlab(ctx), pointTower(ctx), belowHighRise(ctx)]
    : [lowBar(ctx), lowBlock(ctx), belowHighRise(ctx)]
  return { ctx, designs }
}
