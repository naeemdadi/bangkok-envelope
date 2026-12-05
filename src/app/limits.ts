import type { TypeDetails } from '../rules/types'

type Range = { min: number; max: number; step: number }

export const DETAIL_LIMITS: Record<Exclude<keyof TypeDetails, 'everydayGoods'>, Range> = {
  unitSizeM2: { min: 15, max: 500, step: 1 },
  netToGross: { min: 0.4, max: 0.95, step: 0.01 },
  lobbyShare: { min: 0, max: 0.3, step: 0.01 },
}

export const ROAD_WIDTH_LIMIT: Range = { min: 2, max: 100, step: 0.5 }

export const clamp = (v: number, r: Range) => Math.min(r.max, Math.max(r.min, v))
