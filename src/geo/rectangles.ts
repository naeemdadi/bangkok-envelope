import { add, dot, pointInMulti, scale, sub } from './polygon'
import type { MultiPolygon, Ring, Vec } from './types'

/** Frame aligned to a road: u runs along the road, v points into the plot (away from the road). */
export interface RoadFrame {
  origin: Vec
  along: Vec
  inward: Vec
}

/** Axis-aligned rectangle in road-frame coordinates (metres). */
export interface FrameRect {
  u0: number
  u1: number
  v0: number
  v1: number
}

export const toFrame = (f: RoadFrame, p: Vec): Vec => [dot(sub(p, f.origin), f.along), dot(sub(p, f.origin), f.inward)]
export const fromFrame = (f: RoadFrame, [u, v]: Vec): Vec => add(f.origin, add(scale(f.along, u), scale(f.inward, v)))

export const rectRing = (f: RoadFrame, r: FrameRect): Ring =>
  [[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]].map((p) => fromFrame(f, p as Vec))

export const rectWidth = (r: FrameRect) => r.u1 - r.u0
export const rectDepth = (r: FrameRect) => r.v1 - r.v0

const MAX_CELLS_PER_SIDE = 300
const MIN_CELL_M = 0.5

/**
 * Every maximal empty rectangle (aligned to the road frame) inside the area, found on a grid.
 * A cell counts only when all four of its corners are inside, so results never poke outside.
 */
export function maximalRectangles(area: MultiPolygon, f: RoadFrame): FrameRect[] {
  const pts = area.flatMap((poly) => poly[0]).map((p) => toFrame(f, p))
  if (pts.length === 0) return []
  const u0 = Math.min(...pts.map((p) => p[0]))
  const v0 = Math.min(...pts.map((p) => p[1]))
  const span = Math.max(Math.max(...pts.map((p) => p[0])) - u0, Math.max(...pts.map((p) => p[1])) - v0)
  const cell = Math.max(MIN_CELL_M, span / MAX_CELLS_PER_SIDE)
  const nu = Math.ceil((Math.max(...pts.map((p) => p[0])) - u0) / cell)
  const nv = Math.ceil((Math.max(...pts.map((p) => p[1])) - v0) / cell)

  const node = (i: number, j: number) => pointInMulti(fromFrame(f, [u0 + i * cell, v0 + j * cell]), area)
  let below = Array.from({ length: nu + 1 }, (_, i) => node(i, 0))
  const heights = new Array<number>(nu).fill(0)
  const out: FrameRect[] = []

  for (let j = 0; j < nv; j++) {
    const above = Array.from({ length: nu + 1 }, (_, i) => node(i, j + 1))
    for (let i = 0; i < nu; i++) {
      const inside = below[i] && below[i + 1] && above[i] && above[i + 1]
      heights[i] = inside ? heights[i] + 1 : 0
    }
    below = above
    // Largest rectangle in a histogram: each pop yields a maximal rectangle ending at row j
    const stack: number[] = []
    for (let i = 0; i <= nu; i++) {
      const h = i < nu ? heights[i] : 0
      while (stack.length && heights[stack[stack.length - 1]] >= h) {
        const top = stack.pop()!
        const height = heights[top]
        if (height === 0) continue
        const left = stack.length ? stack[stack.length - 1] + 1 : 0
        out.push({ u0: u0 + left * cell, u1: u0 + i * cell, v0: v0 + (j + 1 - height) * cell, v1: v0 + (j + 1) * cell })
      }
      stack.push(i)
    }
  }
  return out
}

export interface RectWish {
  minDepth: number
  maxDepth: number
  maxWidth: number
  maxArea: number
  /** Longest side over shortest side. */
  maxAspect: number
  /** Keep the part of the candidate furthest from the road (true) or nearest to it (false). */
  far: boolean
}

/** Shrink a maximal rectangle to the wish, or return null if it can't meet the minimum depth. */
export function fitWish(r: FrameRect, w: RectWish): FrameRect | null {
  let depth = Math.min(rectDepth(r), w.maxDepth)
  let width = Math.min(rectWidth(r), w.maxWidth)
  width = Math.min(width, depth * w.maxAspect)
  depth = Math.min(depth, width * w.maxAspect)
  if (width * depth > w.maxArea) {
    // Shrink both sides by the same factor so the aspect ratio holds, but never below the minimum depth
    const k = Math.sqrt(w.maxArea / (width * depth))
    depth = Math.max(w.minDepth, depth * k)
    width = w.maxArea / depth
  }
  if (depth < w.minDepth || depth > rectDepth(r) + 1e-9 || width <= 0 || Math.max(width, depth) > Math.min(width, depth) * w.maxAspect + 1e-9) return null
  const mid = (r.u0 + r.u1) / 2
  const v0 = w.far ? r.v1 - depth : r.v0
  return { u0: mid - width / 2, u1: mid + width / 2, v0, v1: v0 + depth }
}
