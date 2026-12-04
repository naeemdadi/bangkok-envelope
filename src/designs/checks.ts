import { edgeSetbacks, heightLimitOver } from '../envelope/envelope'
import { distanceToSegment, dot, edges, signedArea, sub } from '../geo/polygon'
import type { Ring, Vec } from '../geo/types'
import {
  CAR_PARK_ROAD_MIN_M, CAR_PARK_ROAD_THRESHOLD_SPACES, CORNER_NARROW_ROAD_MAX_LENGTH_M, FLOOR_OPEN_OTHER,
  FLOOR_OPEN_RESIDENTIAL, FRONT_SPACE_DEPTH_M, FRONT_SPACE_EXEMPT_DISTANCE_M, FRONT_SPACE_EXEMPT_PERIMETER_SHARE,
  HOTEL_FLOOR_OPEN, HOTEL_ROOMS_LIMIT, MAX_FAR, MIN_OSR, MR33_FRONTAGE_M, MR33_LARGE_THRESHOLD_M2, MR33_MAX_FAR,
  MR33_ROAD_LARGE_M, MR33_ROAD_M, OFFICE_OPERATING_LIMIT_M2, PLANTED_SHARE_OF_OPEN, PLOT_OPEN_OTHER,
  PLOT_OPEN_RESIDENTIAL, RETAIL_OPERATING_TIERS_M2, RETAIL_ORDINANCE, ROAD_BAND_M, ROAD_TIERS,
} from '../rules/constants'
import { RESIDENTIAL, nearStation } from '../rules/program'
import type { Check, CheckStatus, Design, Mass, SiteInput } from '../rules/types'
import type { DesignContext } from './generate'

const TOLERANCE_M = 0.05

/** Closest approach between a footprint and a plot edge. */
function distanceToEdge(ring: Ring, a: Vec, b: Vec): number {
  let best = Infinity
  for (const p of ring) best = Math.min(best, distanceToSegment(p, a, b))
  for (let i = 0; i < ring.length; i++) {
    const q = ring[(i + 1) % ring.length]
    best = Math.min(best, distanceToSegment(a, ring[i], q), distanceToSegment(b, ring[i], q))
  }
  return best
}

const status = (ok: boolean): CheckStatus => (ok ? 'pass' : 'fail')
const atLeast = (value: number, limit: number) => value >= limit - 1e-6 * Math.max(1, Math.abs(limit))
const groundMass = (d: Design): Mass => d.masses[0]
const largestFloor = (d: Design) => Math.max(...d.masses.map((m) => Math.abs(signedArea(m.ring))))

/** BCP 17 use limit. Returns whether the design relied on a BCP 36 road tier to go past the base limit. */
function useCheck(input: SiteInput, d: Design, viaRoadM: number | undefined): { check: Check; viaRoad: boolean } {
  const clause = 'BCP 2556 cl. 17'
  const t = input.type
  const ok = (check: Check) => ({ check, viaRoad: false })
  if (t === 'condo' || t === 'apartment') return ok({ id: 'use', status: 'pass', clause, note: 'useNotLimited' })
  if (t === 'retail' && input.details.everydayGoods) return ok({ id: 'use', status: 'info', clause, note: 'retailUnchecked' })
  const value = t === 'hotel' ? d.units : d.netM2
  const unit = t === 'hotel' ? 'rooms' : 'm2'
  const baseLimit = t === 'hotel' ? HOTEL_ROOMS_LIMIT : t === 'office' ? OFFICE_OPERATING_LIMIT_M2 : RETAIL_OPERATING_TIERS_M2[0]
  if (value <= baseLimit) return ok({ id: 'use', status: 'pass', value, limit: baseLimit, unit, clause, note: d.capped ? 'useCapped' : undefined })
  if (nearStation(input)) {
    return ok({ id: 'use', status: 'pass', value, unit, clause: `${clause}, 37`, note: input.station?.fromPlatform ? undefined : 'stationPoint' })
  }
  if (viaRoadM) {
    const onward = input.frontages.some((f) => f.widthM >= viaRoadM && f.onwardConfirmed)
    return { check: { id: 'use', status: onward ? 'pass' : 'confirm', value, unit, clause: `${clause}, 36`, note: onward ? undefined : 'onwardUnconfirmed' }, viaRoad: true }
  }
  return ok({ id: 'use', status: 'fail', value, limit: baseLimit, unit, clause })
}

function roadTierCheck(input: SiteInput, viaRoadM: number): Check {
  const tier = ROAD_TIERS.find((t) => t.roadM >= viaRoadM)!
  const es = edges(input.plot)
  const f = input.frontages.find((fr) => fr.widthM >= viaRoadM && es[fr.edge].length >= tier.frontageM)!
  const e = es[f.edge]
  const depth = Math.max(...input.plot.map((p) => dot(sub(p, e.a), [-e.outward[0], -e.outward[1]])))
  if (depth > tier.depthM) return { id: 'roadTier', status: 'warn', value: depth, limit: tier.depthM, unit: 'm', clause: 'BCP 2556 cl. 36', note: 'depthBeyondTier' }
  return {
    id: 'roadTier', status: f.onwardConfirmed ? 'pass' : 'confirm', value: e.length, limit: tier.frontageM, unit: 'm',
    clause: 'BCP 2556 cl. 36', note: f.onwardConfirmed ? undefined : 'onwardUnconfirmed',
  }
}

export function designChecks(ctx: DesignContext, d: Design): Check[] {
  const { input, plotArea, control } = ctx
  const residential = RESIDENTIAL[input.type]
  const es = edges(input.plot)
  const checks: Check[] = []
  const add = (c: Check) => checks.push(c)

  add({ id: 'zone', status: !input.inZone ? 'fail' : input.nearZoneEdge ? 'warn' : 'pass', clause: 'BCP 2556 cl. 7, 17', note: input.nearZoneEdge ? 'nearZoneEdge' : undefined })
  const use = useCheck(input, d, ctx.limit.viaRoadM)
  add(use.check)
  if (use.viaRoad && ctx.limit.viaRoadM) add(roadTierCheck(input, ctx.limit.viaRoadM))

  add({ id: 'far', status: status(d.gfaM2 <= MAX_FAR * plotArea + 1e-6), value: d.gfaM2 / plotArea, limit: MAX_FAR, unit: 'ratio', clause: 'BCP 2556 cl. 4, 17' })
  add({ id: 'planOpen', status: status(atLeast(d.openM2, MIN_OSR * d.gfaM2)), value: d.openM2, limit: MIN_OSR * d.gfaM2, unit: 'm2', clause: 'BCP 2556 cl. 17' })
  const plantedNeed = PLANTED_SHARE_OF_OPEN * MIN_OSR * d.gfaM2
  add({ id: 'planted', status: status(atLeast(d.plantedM2, plantedNeed)), value: d.plantedM2, limit: plantedNeed, unit: 'm2', clause: 'BCP 2556 cl. 17', note: d.basementLevels > 0 ? 'basementInPlanted' : undefined })
  const plotShare = residential ? PLOT_OPEN_RESIDENTIAL : PLOT_OPEN_OTHER
  add({ id: 'lawOpenPlot', status: status(atLeast(d.openM2, plotShare * plotArea)), value: d.openM2, limit: plotShare * plotArea, unit: 'm2', clause: d.mr33 ? 'MR 33 cl. 6' : 'BMA 2544 cl. 52' })
  const floorShare = residential ? FLOOR_OPEN_RESIDENTIAL : input.type === 'hotel' ? HOTEL_FLOOR_OPEN : FLOOR_OPEN_OTHER
  add({ id: 'lawOpenFloor', status: status(atLeast(d.openM2, floorShare * largestFloor(d))), value: d.openM2, limit: floorShare * largestFloor(d), unit: 'm2', clause: input.type === 'hotel' ? 'Hotel MR 2566 cl. 18' : 'MR 55 cl. 33' })

  // Setbacks: every mass against every edge's required distance
  const setbacks = edgeSetbacks(input, d.mr33)
  const worst = (pick: (i: number) => boolean) => {
    let gap = Infinity
    let need = 0
    es.forEach((e, i) => {
      if (!pick(i)) return
      const dist = Math.min(...d.masses.map((m) => distanceToEdge(m.ring, e.a, e.b)))
      if (dist - setbacks[i] < gap - need) [gap, need] = [dist, setbacks[i]]
    })
    return { gap, need }
  }
  const isRoad = (i: number) => input.frontages.some((f) => f.edge === i)
  const road = worst(isRoad)
  const widthsConfirmed = input.frontages.every((f) => f.widthConfirmed)
  const roadOk = road.gap + TOLERANCE_M >= road.need
  add({ id: 'roadSetback', status: roadOk && !widthsConfirmed ? 'confirm' : status(roadOk), value: road.gap, limit: road.need, unit: 'm', clause: d.mr33 ? 'BMA 2544 cl. 50, MR 33 cl. 4' : 'BMA 2544 cl. 50, MR 55 cl. 41', note: widthsConfirmed ? undefined : 'widthEstimated' })
  const side = worst((i) => !isRoad(i))
  if (side.gap < Infinity) add({ id: 'boundary', status: status(side.gap + TOLERANCE_M >= side.need), value: side.gap, limit: side.need, unit: 'm', clause: d.mr33 ? 'MR 33 cl. 4' : 'BMA 2544 cl. 54, 55' })

  const ground = groundMass(d)
  if (ground.floors > 3) {
    const e = es[control.roads[0].edge]
    const v = Math.min(...ground.ring.map((p) => dot(sub(p, e.a), [-e.outward[0], -e.outward[1]])))
    const facing = Math.max(...ground.ring.map((p) => dot(sub(p, e.a), e.dir))) - Math.min(...ground.ring.map((p) => dot(sub(p, e.a), e.dir)))
    const perimeter = ground.ring.reduce((s, p, i) => s + Math.hypot(...sub(ground.ring[(i + 1) % ground.ring.length], p)), 0)
    const exempt = v <= FRONT_SPACE_EXEMPT_DISTANCE_M && facing > FRONT_SPACE_EXEMPT_PERIMETER_SHARE * perimeter
    add({ id: 'frontSpace', status: status(exempt || v + TOLERANCE_M >= FRONT_SPACE_DEPTH_M), value: v, limit: FRONT_SPACE_DEPTH_M, unit: 'm', clause: 'BMA 2544 cl. 52(6), 53', note: exempt ? 'frontSpaceExempt' : undefined })
  }

  const plane = d.masses.map((m) => ({ top: m.top, limit: heightLimitOver(input, control, m.ring) }))
  const tightest = plane.reduce((a, b) => (b.limit - b.top < a.limit - a.top ? b : a))
  add({ id: 'heightPlane', status: status(tightest.top <= tightest.limit + TOLERANCE_M), value: tightest.top, limit: tightest.limit, unit: 'm', clause: 'MR 55 cl. 44 to 46, BMA 2544 cl. 49', note: control.note })

  if (control.cornerNarrowEdge !== undefined) {
    const e = es[control.cornerNarrowEdge]
    const along = d.masses.flatMap((m) => m.ring.map((p) => dot(sub(p, e.a), e.dir)))
    const len = Math.max(...along) - Math.min(...along)
    add({ id: 'cornerLength', status: status(len <= CORNER_NARROW_ROAD_MAX_LENGTH_M), value: len, limit: CORNER_NARROW_ROAD_MAX_LENGTH_M, unit: 'm', clause: 'MR 55 cl. 46' })
  }

  if (d.mr33) {
    const roadNeed = d.gfaM2 > MR33_LARGE_THRESHOLD_M2 ? MR33_ROAD_LARGE_M : MR33_ROAD_M
    const access = input.frontages.find((f) => f.widthM >= roadNeed && es[f.edge].length >= MR33_FRONTAGE_M)
    add({ id: 'mr33Access', status: !access ? 'fail' : access.onwardConfirmed ? 'pass' : 'confirm', value: Math.max(...input.frontages.map((f) => f.widthM)), limit: roadNeed, unit: 'm', clause: 'MR 33 cl. 2', note: access && !access.onwardConfirmed ? 'onwardUnconfirmed' : undefined })
    add({ id: 'fireLane', status: 'pass', clause: 'MR 33 cl. 3, 4', note: 'fireLaneByConstruction' })
    add({ id: 'mr33Far', status: status(d.gfaM2 / plotArea <= MR33_MAX_FAR), value: d.gfaM2 / plotArea, limit: MR33_MAX_FAR, unit: 'ratio', clause: 'MR 33 cl. 5', note: 'mr33NeverBinds' })
  }

  add({ id: 'parking', status: status(d.parkingProvided >= d.parkingRequired), value: d.parkingProvided, limit: d.parkingRequired, unit: 'spaces', clause: 'MR 7 cl. 3(1), BMA 2544 cl. 84', note: 'parkingAssumption' })
  if (d.parkingRequired >= CAR_PARK_ROAD_THRESHOLD_SPACES) {
    const widest = Math.max(...input.frontages.map((f) => f.widthM))
    add({ id: 'carParkAccess', status: status(widest >= CAR_PARK_ROAD_MIN_M), value: widest, limit: CAR_PARK_ROAD_MIN_M, unit: 'm', clause: 'BMA 2544 cl. 90' })
  }
  if (input.plannedReserves.length > 0) add({ id: 'plannedRoad', status: 'warn', clause: 'BCP 2556 cl. 45', note: 'reserveExcluded' })

  for (const f of input.frontages.filter((fr) => fr.band)) {
    const e = es[f.edge]
    const gap = Math.min(...d.masses.map((m) => distanceToEdge(m.ring, e.a, e.b)))
    add({ id: 'roadBand', status: status(gap + TOLERANCE_M >= ROAD_BAND_M), value: gap, limit: ROAD_BAND_M, unit: 'm', clause: 'BMA 2540 ordinance', note: f.band!.confidence === 'probable' ? 'bandProbable' : 'bandKeptClear' })
  }
  for (const cap of input.heightCaps) {
    add({ id: 'heightCap', status: status(d.heightM <= cap.maxHeightM + TOLERANCE_M), value: d.heightM, limit: cap.maxHeightM, unit: 'm', clause: 'BMA 2522 ordinance', note: cap.partial ? 'capWholePlot' : undefined })
  }
  if (input.materialsNote) add({ id: 'materials', status: 'info', clause: 'MR 2563 (Victory Monument)', note: 'materialsRule' })
  if (input.type === 'retail') add(retailOrdinanceCheck(input, d))
  return checks
}

function retailOrdinanceCheck(input: SiteInput, d: Design): Check {
  const clause = 'BMA 2548 ordinance (zone 3)'
  if (!input.details.everydayGoods) return { id: 'retailOrdinance', status: 'info', clause, note: 'retailOff' }
  const es = edges(input.plot)
  const roadOk = input.frontages.some((f) => f.widthM >= RETAIL_ORDINANCE.roadM)
  const front = Math.min(...input.frontages.map((f) => Math.min(...d.masses.map((m) => distanceToEdge(m.ring, es[f.edge].a, es[f.edge].b)))))
  const sides = es.filter((e) => !input.frontages.some((f) => f.edge === e.index))
    .map((e) => Math.min(...d.masses.map((m) => distanceToEdge(m.ring, e.a, e.b))))
  if (d.usableM2 < RETAIL_ORDINANCE.minAreaM2) {
    return { id: 'retailOrdinance', status: 'pass', value: d.usableM2, limit: RETAIL_ORDINANCE.minAreaM2, unit: 'm2', clause, note: 'retailBelowThreshold' }
  }
  const ok = d.usableM2 <= RETAIL_ORDINANCE.maxAreaM2 && roadOk && front >= RETAIL_ORDINANCE.frontSetbackM &&
    sides.every((s) => s >= RETAIL_ORDINANCE.sideSetbackM) && d.openM2 >= RETAIL_ORDINANCE.openShare * Math.abs(signedArea(input.plot))
  return { id: 'retailOrdinance', status: ok ? 'confirm' : 'fail', value: d.usableM2, limit: RETAIL_ORDINANCE.maxAreaM2, unit: 'm2', clause, note: 'retailUnchecked' }
}
