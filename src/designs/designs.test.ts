import { expect, test } from 'vitest'
import { buildableFootprint, edgeSetbacks, heightControl, heightLimitAt } from '../envelope/envelope'
import { multiArea } from '../geo/polygon'
import { rectPlot, road, siteInput } from '../test/factories'
import type { Design } from '../rules/types'
import { generateDesigns } from './generate'

const failures = (d: Design) => d.checks.filter((c) => c.status === 'fail').map((c) => c.id)
const check = (d: Design, id: string) => d.checks.find((c) => c.id === id)

test('a 40 x 60 m condo plot on a 20 m road matches the hand-worked envelope and gives three passing designs', () => {
  const input = siteInput()
  expect(edgeSetbacks(input, true)).toEqual([6, 6, 6, 6])
  expect(edgeSetbacks(input, false)).toEqual([2, 3, 3, 3])
  expect(multiArea(buildableFootprint(input, true))).toBeCloseTo(48 * 28, 0)
  const control = heightControl(input)
  expect(heightLimitAt(input, control, [30, 6])).toBeCloseTo(52)
  expect(heightLimitAt(input, control, [30, 34])).toBeCloseTo(108)

  const { designs } = generateDesigns(input)
  expect(designs.map((d) => d.id)).toEqual(['A', 'B', 'C'])
  for (const d of designs) {
    expect(d.masses.length).toBeGreaterThan(0)
    expect(failures(d)).toEqual([])
    expect(d.gfaM2).toBeLessThanOrEqual(8 * 2400 + 1e-6)
    expect(d.parkingProvided).toBeGreaterThanOrEqual(d.parkingRequired)
  }
  const [a, b, c] = designs
  expect(a.mr33 && b.mr33).toBe(true)
  expect(a.gfaM2).toBeGreaterThan(8 * 2400 * 0.8)
  expect(b.heightM).toBeGreaterThan(a.heightM)
  expect(c.mr33).toBe(false)
  expect(c.heightM).toBeLessThan(23)
  expect(c.gfaM2).toBeLessThan(10_000)
  expect(check(a, 'mr33Access')?.status).toBe('pass')
})

test('on an 8 m soi no high-rise is allowed, so all three designs are distinct low-rise schemes that pass', () => {
  const input = siteInput({ frontages: [road(0, 8)] })
  const [a, b, c] = generateDesigns(input).designs
  expect([a.kind, b.kind, c.kind]).toEqual(['lowBar', 'lowBlock', 'belowHighRise'])
  for (const d of [a, b, c]) {
    expect(d.masses.length).toBeGreaterThan(0)
    expect(failures(d)).toEqual([])
    expect(d.mr33).toBe(false)
    expect(d.heightM).toBeLessThan(23)
    expect(d.floors).toBeGreaterThanOrEqual(3)
  }
  expect(edgeSetbacks(input, false)[0]).toBe(2)
})

test('a deep 30 x 300 m plot keeps its low-rise footprint and its tower stays within 10:1 slenderness', () => {
  const input = siteInput({ plot: rectPlot(30, 300), frontages: [road(0, 30)] })
  expect(multiArea(buildableFootprint(input, false))).toBeCloseTo((30 - 6) * (300 - 2 - 3), -1)
  const [, b, c] = generateDesigns(input).designs
  expect(c.masses.length).toBeGreaterThan(0)
  const plate = Math.sqrt(Math.abs(b.coverageM2))
  expect(b.heightM).toBeLessThanOrEqual(10 * plate + 1e-6)
  expect(b.limitedBy).toBe('slenderness')
})

test('a large plot on a 16 m road stops at 30,000 m² and says so, and an 18 m road lifts that cap', () => {
  const plot = rectPlot(100, 110)
  const [onSixteen] = generateDesigns(siteInput({ plot, frontages: [road(0, 16)] })).designs
  expect(onSixteen.gfaM2).toBeLessThanOrEqual(30_000)
  expect(onSixteen.limitedBy).toBe('mr33Total')
  expect(failures(onSixteen)).toEqual([])

  const [onEighteen] = generateDesigns(siteInput({ plot, frontages: [road(0, 18)] })).designs
  expect(onEighteen.gfaM2).toBeGreaterThan(30_000)
  expect(onEighteen.limitedBy).not.toBe('mr33Total')
})

test('a hotel far from a station on a narrow soi is capped at 80 rooms, and a station lifts the cap', () => {
  const narrow = siteInput({ type: 'hotel', frontages: [road(0, 8)] })
  const capped = generateDesigns(narrow).designs[2]
  expect(capped.units).toBeLessThanOrEqual(80)
  expect(check(capped, 'use')?.status).toBe('pass')

  const wide = siteInput({ type: 'hotel', plot: rectPlot(80, 60), station: { distanceM: 300, name: 'Phrom Phong', fromPlatform: true } })
  const big = generateDesigns(wide).designs[0]
  expect(big.units).toBeGreaterThan(80)
  expect(check(big, 'use')).toMatchObject({ status: 'pass', clause: 'BCP 2556 cl. 17, 37' })
})

test('an office over 10,000 m² relying on a 12 m road needs the onward road confirmed', () => {
  const input = siteInput({ type: 'office', plot: rectPlot(80, 60), frontages: [road(0, 16, { onwardConfirmed: false })] })
  const a = generateDesigns(input).designs[0]
  expect(a.netM2).toBeGreaterThan(10_000)
  expect(check(a, 'use')?.status).toBe('confirm')
  expect(check(a, 'roadTier')?.status).toBe('confirm')
  expect(check(a, 'mr33Access')?.status).toBe('confirm')
})

test('a corner plot takes its height plane from the wider road and caps length along the narrower one', () => {
  const input = siteInput({ frontages: [road(0, 30), road(1, 12)] })
  const control = heightControl(input)
  expect(control.roads.map((r) => r.widthM)).toEqual([30])
  expect(control.cornerNarrowEdge).toBe(1)
  const a = generateDesigns(input).designs[0]
  expect(check(a, 'cornerLength')?.status).toBe('pass')
})

test('the Narathiwat band keeps every mass 15 m off that road and the Victory Monument cap holds heights to 16 m', () => {
  const band = { id: 'narathiwat-2540', maxHeightM: 12, maxFloorAreaM2: 1000, confidence: 'confirmed' as const }
  const banded = generateDesigns(siteInput({ frontages: [road(0, 30, { band })] })).designs
  for (const d of banded.filter((x) => x.masses.length)) expect(check(d, 'roadBand')?.status).toBe('pass')

  const capped = generateDesigns(siteInput({ heightCaps: [{ id: 'victory-200', maxHeightM: 16, partial: false }] })).designs
  for (const d of capped.filter((x) => x.masses.length)) {
    expect(d.heightM).toBeLessThanOrEqual(16)
    expect(check(d, 'heightCap')?.status).toBe('pass')
  }
})

test('everyday-goods retail on a road under 30 m is held below the 300 m² BMA 2548 threshold', () => {
  const input = siteInput({ type: 'retail', details: { unitSizeM2: 0, netToGross: 0.7, lobbyShare: 0, everydayGoods: true } })
  const c = generateDesigns(input).designs[2]
  expect(c.usableM2).toBeGreaterThan(0)
  expect(c.usableM2).toBeLessThan(300)
  expect(check(c, 'retailOrdinance')?.status).toBe('pass')
})

test('a plot with no frontage road gets no designs', () => {
  expect(generateDesigns(siteInput({ frontages: [] })).designs).toEqual([])
})
