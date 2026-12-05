import { expect, test } from 'vitest'
import { buildableFootprint } from '../envelope/envelope'
import { road, siteInput } from '../test/factories'
import { localFrame } from './frame'
import { dedupeRing, multiArea, pointInMulti, selfIntersects } from './polygon'
import { fitWish, maximalRectangles, rectDepth, rectWidth } from './rectangles'
import type { Ring } from './types'

test('the local frame round-trips Bangkok coordinates and measures a known distance', () => {
  const frame = localFrame([100.5724, 13.7363])
  const p = frame.toLocal([100.5824, 13.7463])
  const back = frame.toLngLat(p)
  expect(back[0]).toBeCloseTo(100.5824, 9)
  expect(back[1]).toBeCloseTo(13.7463, 9)
  // 0.01° of latitude near 13.7° N is about 1,106 m
  expect(p[1]).toBeCloseTo(1106.0, 0)
})

test('an L-shaped plot loses its inner corner to a rounded setback and the rectangle search stays inside it', () => {
  const plot: Ring = [[0, 0], [60, 0], [60, 30], [30, 30], [30, 60], [0, 60]]
  const input = siteInput({ plot, frontages: [road(0, 20)] })
  const foot = buildableFootprint(input, true)
  // 6 m everywhere: the reflex corner at (30, 30) must keep 6 m clear
  expect(pointInMulti([35, 35], foot)).toBe(false)
  expect(pointInMulti([24, 36], foot)).toBe(false)
  expect(pointInMulti([20, 20], foot)).toBe(true)
  // Two 6 m-inset arms plus the sliver more than 6 m from the reflex corner: 36 - 9π
  expect(multiArea(foot)).toBeCloseTo(48 * 18 + 18 * 30 + 36 - 9 * Math.PI, 0)

  const frame = { origin: [0, 0] as [number, number], along: [1, 0] as [number, number], inward: [0, 1] as [number, number] }
  const rects = maximalRectangles(foot, frame)
  expect(rects.length).toBeGreaterThan(0)
  for (const r of rects) {
    for (const corner of [[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]] as [number, number][]) {
      expect(pointInMulti([corner[0] + 1e-6 * Math.sign(24 - corner[0]), corner[1] + 1e-6 * Math.sign(24 - corner[1])], foot)).toBe(true)
    }
  }
  const largest = rects.reduce((a, b) => (rectWidth(b) * rectDepth(b) > rectWidth(a) * rectDepth(a) ? b : a))
  expect(rectWidth(largest) * rectDepth(largest)).toBeGreaterThan(800)
})

test('fitting a rectangle to a wish respects depth, aspect ratio and area and keeps the far side', () => {
  const big = { u0: 0, u1: 50, v0: 0, v1: 40 }
  const r = fitWish(big, { minDepth: 18, maxDepth: 45, maxWidth: 45, maxArea: 900, maxAspect: 1.5, far: true })!
  expect(rectWidth(r) * rectDepth(r)).toBeCloseTo(900)
  expect(Math.max(rectWidth(r), rectDepth(r)) / Math.min(rectWidth(r), rectDepth(r))).toBeLessThanOrEqual(1.5)
  expect(r.v1).toBe(40)
  expect(fitWish({ u0: 0, u1: 50, v0: 0, v1: 10 }, { minDepth: 18, maxDepth: 45, maxWidth: 45, maxArea: 900, maxAspect: 1.5, far: true })).toBeNull()
})

test('plot outlines lose duplicate corners and a bow-tie is reported as crossing itself', () => {
  const square: Ring = [[0, 0], [40, 0], [40, 0.2], [40, 40], [0, 40], [0, 0.1]]
  expect(dedupeRing(square)).toEqual([[0, 0], [40, 0], [40, 40], [0, 40]])
  expect(selfIntersects(dedupeRing(square))).toBe(false)
  expect(selfIntersects([[0, 0], [40, 40], [40, 0], [0, 40]])).toBe(true)
})
