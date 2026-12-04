// Every legal number the tool applies. Sources and cross-checks: research/bangkok-rules.md

// BCP 2556 clause 17 (ย.10)
export const ZONE_CODE = 'ย.10'
export const MAX_FAR = 8
export const MIN_OSR = 0.04
export const PLANTED_SHARE_OF_OPEN = 0.5
export const ZONE_EDGE_WARNING_M = 5

// BCP 2556 clause 17 use limits, clause 36 road tiers, clause 37 stations
export const HOTEL_ROOMS_LIMIT = 80
export const OFFICE_OPERATING_LIMIT_M2 = 10_000
export const RETAIL_OPERATING_TIERS_M2 = [5_000, 10_000] as const
export const STATION_RADIUS_M = 500
export const ROAD_TIERS = [
  { roadM: 10, frontageM: 12, onwardM: 8, depthM: 200 },
  { roadM: 12, frontageM: 12, onwardM: 8, depthM: 200 },
  { roadM: 16, frontageM: 16, onwardM: 12, depthM: 300 },
  { roadM: 30, frontageM: 30, onwardM: 16, depthM: 500 },
] as const

// MR 33 (high-rise and extra-large buildings)
export const HIGH_RISE_M = 23
export const EXTRA_LARGE_M2 = 10_000
export const MR33_BOUNDARY_M = 6
export const MR33_MAX_FAR = 10
export const MR33_FRONTAGE_M = 12
export const MR33_ROAD_M = 10
export const MR33_ROAD_LARGE_M = 18
export const MR33_LARGE_THRESHOLD_M2 = 30_000
export const MR33_OPEN_RESIDENTIAL = 0.3
export const MR33_OPEN_OTHER = 0.1

// MR 55 clauses 33, 41, 44 to 46 and BMA 2544 clauses 49 to 55
export const HEIGHT_PLANE_RATIO = 2
export const CENTRELINE_SETBACK_M = 6
export const NARROW_ROAD_M = 10
export const WIDE_ROAD_M = 20
export const WIDE_ROAD_SETBACK_M = 2
export const MEDIUM_ROAD_SETBACK_SHARE = 0.1
export const OPENINGS_SETBACK_LOW_M = 2
export const OPENINGS_SETBACK_M = 3
export const OPENINGS_HEIGHT_SPLIT_M = 9
export const FLOOR_OPEN_RESIDENTIAL = 0.3
export const FLOOR_OPEN_OTHER = 0.1
export const PLOT_OPEN_RESIDENTIAL = 0.3
export const PLOT_OPEN_OTHER = 0.1
export const FRONT_SPACE_DEPTH_M = 12
export const FRONT_SPACE_EXEMPT_DISTANCE_M = 20
export const FRONT_SPACE_EXEMPT_PERIMETER_SHARE = 1 / 8
export const OPPOSITE_ROADS_MAX_GAP_M = 60
export const CORNER_NARROW_ROAD_MAX_LENGTH_M = 60
export const CORNER_SPLAY_M = 4
export const CORNER_SPLAY_MAX_ANGLE_DEG = 135
export const CORNER_SPLAY_ROAD_RANGE_M = [3, 8] as const

// Hotel MR 2566 clause 18
export const HOTEL_FLOOR_OPEN = 0.1

// Parking: MR 7 clause 3(1) and BMA 2544 clauses 83 to 90
export const LARGE_BUILDING_M2_PER_SPACE = 120
export const UNIT_PER_SPACE_MIN_SIZE_M2 = 60
export const OFFICE_M2_PER_SPACE = 60
export const RETAIL_M2_PER_SPACE = 20
export const HOTEL_LOBBY_M2_PER_SPACE = 10
export const HOTEL_FIRST_ROOMS = 30
export const HOTEL_FIRST_SPACES = 10
export const HOTEL_ROOMS_PER_SPACE_TO_100 = 5
export const HOTEL_ROOMS_PER_SPACE_ABOVE_100 = 10
export const CAR_PARK_ROAD_MIN_M = 6
export const CAR_PARK_ROAD_THRESHOLD_SPACES = 15

// Overlays (BMA 2522 and 2540 ordinances, BMA 2548 retail)
export const ROAD_BAND_M = 15
export const RETAIL_ORDINANCE = {
  minAreaM2: 300,
  maxAreaM2: 1_000,
  roadM: 30,
  frontSetbackM: 50,
  sideSetbackM: 6,
  openShare: 0.3,
} as const

// Planning assumptions (not law), shown in the UI as such
export const PARKING_M2_PER_SPACE = 30
export const MAX_BASEMENT_LEVELS = 3
export const MAX_PODIUM_FLOORS = 4
export const GROUND_FLOOR_M = 4.5
export const PARKING_FLOOR_M = 3
