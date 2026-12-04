/** [x, y] in metres in a local frame. */
export type Vec = [number, number]
/** [longitude, latitude] in degrees. */
export type LngLat = [number, number]
/** Open ring (no repeated closing point), counter-clockwise for outer rings. */
export type Ring = Vec[]
/** Outer ring followed by holes. */
export type Polygon = Ring[]
export type MultiPolygon = Polygon[]
