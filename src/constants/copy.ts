import type { BuildingType, CheckId, CheckStatus, Design, NoteId } from '../rules/types'

export const APP = {
  title: 'Bangkok plot envelope',
  subtitle: 'ย.10 high-density residential zone · Bangkok Comprehensive Plan 2556',
  loading: 'Loading site data…',
  loadError: 'Site data failed to load. Reload the page to try again.',
  sourcesLink: 'Rules and sources',
}

export const INPUTS = {
  panelLabel: 'Inputs',
  areaLabel: 'ย.10 area',
  areaOption: (n: number, station: string | null, ha: number) => `Area ${n + 1}${station ? ` · near ${station}` : ''} · ${ha} ha`,
  drawPlot: 'Draw plot',
  redrawPlot: 'Redraw plot',
  drawHint: 'Click the plot corners on the map, then click the first corner again to close it. Drag corners afterwards to adjust.',
  clearPlot: 'Clear',
  typeLabel: 'Building type',
  detailsHeading: 'Programme',
  unitSize: (t: BuildingType) => (t === 'hotel' ? 'Average key size (m², net)' : 'Average unit size (m², net)'),
  netToGross: 'Net to gross ratio',
  lobbyShare: 'Lobby share of floor area',
  everydayGoods: 'Sells everyday goods (supermarket type)',
  everydayGoodsHint: 'Turns on the BMA 2548 retail ordinance',
  frontageHeading: 'Plot edges',
  frontageHint: 'Tick the edges that face a public road and confirm each road’s right-of-way width.',
  edgeLabel: (i: number, len: number) => `Edge ${i + 1} · ${len.toFixed(1)} m`,
  facesRoad: 'Faces a public road',
  roadWidth: 'Right-of-way (m)',
  widthConfirmed: 'Width confirmed',
  onwardConfirmed: 'Road keeps its width to the next road',
  onwardHint: 'Needed for BCP 36 and MR 33 cl. 2. We can’t see road widths beyond the plot.',
  roadFromClass: (name: string | null, cls: string) => `${name ?? 'Unnamed road'} · ${cls}, width estimated from road class`,
  roadFromPlanned: (name: string | null, code: string) => `${name ?? 'Road'} · BMA planned road ${code}`,
  noRoad: 'No road found along this edge',
  bandOnEdge: 'BMA 15 m road band applies to this edge',
}

export const TYPE_NAMES: Record<BuildingType, string> = {
  condo: 'Condominium',
  apartment: 'Apartment for rent',
  hotel: 'Hotel',
  office: 'Office',
  retail: 'Retail',
}

export const RESULTS = {
  emptyTitle: 'Draw a plot to start',
  emptyBody: 'Pick an ย.10 area, draw your plot on the map and tell us which edges face a road. The rules, envelope and three concept designs update as you go.',
  outsideZone: (zone: string | null) => `This plot is in ${zone ?? 'no mapped zone'}. The tool only covers ย.10.`,
  noFrontage: 'Mark at least one edge as facing a public road to build the envelope.',
  rulesHeading: 'Rules for this plot',
  designsHeading: 'Concept designs',
  checklistHeading: (id: string) => `Checklist · design ${id}`,
  showEnvelope: 'Envelope',
  plotArea: 'Plot area',
  maxFloorArea: 'Max floor area (FAR 8)',
  openSpace: 'Open space',
  openSpaceValue: (osr: number) => `≥ 4% of floor area (${Math.round(osr).toLocaleString()} m² at full FAR), half planted`,
  station: 'Nearest station',
  stationValue: (name: string, m: number, platform: boolean) => `${name} · ${Math.round(m)} m${platform ? '' : ' (from station point)'}`,
  noStation: 'None within 2 km',
  heightControl: 'Height plane',
  heightControlValue: '2 × distance to far side of the road',
  overlays: 'Overlays',
  noOverlay: 'None found',
  useLimit: 'Use limit',
  useLimitValue: (maxGfa: number, viaRoadM?: number) =>
    Number.isFinite(maxGfa)
      ? `Up to ${Math.round(maxGfa).toLocaleString()} m² floor area`
      : viaRoadM ? `No limit with a ${viaRoadM} m road (confirm it)` : 'No size limit',
  overlayCap: (m: number, partial: boolean) => `Height cap ${m} m${partial ? ' (plot partly inside)' : ''}`,
  overlayBand: (edge: number, m: number) => `15 m road band on edge ${edge + 1} (${m} m max)`,
  limit: 'limit',
  pickDesign: 'Pick a design to see its checklist.',
  panelLabel: 'Results',
  doesNotFit: 'Doesn’t fit',
  reason: { noBuildable: 'No buildable area left after setbacks.', noFrontage: 'No frontage road.', tooSmall: 'Nothing fits the rules on this plot.' } satisfies Record<NonNullable<Design['reason']>, string>,
  metrics: {
    floorArea: 'Floor area',
    far: 'FAR',
    height: 'Height',
    floors: 'Floors',
    units: (t: BuildingType) => (t === 'hotel' ? 'Rooms' : t === 'office' || t === 'retail' ? 'Net area' : 'Units'),
    parking: 'Parking',
    basements: 'Basements',
    open: 'Open space',
  },
  passCount: (pass: number, total: number) => `${pass}/${total} pass`,
  confirmCount: (n: number) => `${n} to confirm`,
  failCount: (n: number) => `${n} fail`,
  assumptions: 'Counts every floor (basements and parking too) for FAR. Parking is estimated at 30 m² a space.',
}

export const DESIGN_NAMES: Record<Design['id'], { title: string; blurb: string }> = {
  A: { title: 'Podium + slab', blurb: 'Podium on the high-rise footprint, slab tower at the back' },
  B: { title: 'Point tower', blurb: 'Compact tower set far from the road, all parking below ground' },
  C: { title: 'Below high-rise', blurb: 'Under 23 m and 10,000 m², so MR 33 doesn’t apply' },
}

export const STATUS_LABEL: Record<CheckStatus, string> = {
  pass: 'Pass',
  fail: 'Fail',
  confirm: 'Confirm',
  warn: 'Check',
  info: 'Note',
}

export const CHECK_LABEL: Record<CheckId, string> = {
  zone: 'Plot is in zone ย.10',
  use: 'Use allowed at this size',
  roadTier: 'Road tier for the larger use',
  far: 'Floor area ratio',
  planOpen: 'Open space ratio (plan)',
  planted: 'Planted, permeable ground',
  lawOpenPlot: 'Open space share of plot',
  lawOpenFloor: 'Open space vs largest floor',
  roadSetback: 'Setback from road',
  frontSpace: 'Front open space',
  heightPlane: 'Height plane from road',
  cornerLength: 'Length along narrower road',
  boundary: 'Distance from neighbours',
  mr33Access: 'High-rise road access',
  fireLane: 'Fire lane around building',
  mr33Far: 'High-rise FAR cap',
  parking: 'Car parking',
  carParkAccess: 'Car park road width',
  plannedRoad: 'Planned road widening',
  roadBand: 'BMA 15 m road band',
  heightCap: 'Overlay height cap',
  materials: 'Colours and materials',
  retailOrdinance: 'BMA retail ordinance',
}

export const NOTE: Record<NoteId, string> = {
  nearZoneEdge: 'Within 5 m of a zone edge. Our zone map is generalised by up to 2 m, so check the official map.',
  stationPoint: 'Measured from the station point; no platform is mapped there.',
  useCapped: 'Floor area was reduced to stay within this limit.',
  useNotLimited: 'The plan puts no size limit on this use in ย.10.',
  onwardUnconfirmed: 'Confirm the road keeps its width to the next road (and connects at both ends).',
  depthBeyondTier: 'The plot runs deeper from the road than the tier allows. We read this as limiting where the use sits.',
  widthEstimated: 'Road width is an estimate. Confirm it on the plot edges list.',
  fireLaneByConstruction: 'The 6 m strip around every high-rise mass holds the 6 m fire lane.',
  mr33NeverBinds: 'Never binds in ย.10, where the plan caps FAR at 8.',
  parkingAssumption: 'Larger of MR 7, BMA 2544 and 1 space per 120 m² for large buildings.',
  basementInPlanted: 'Ground over basements is not counted as permeable.',
  reserveExcluded: 'Land in the planned road reserve is left out of the buildable area.',
  bandKeptClear: 'Nothing over 12 m or 1,000 m² within 15 m of this road; the design keeps out of the band.',
  bandProbable: 'The ordinance doesn’t name the road. We matched it to Charoen Rat Rd from its districts and end points.',
  capWholePlot: 'The plot is only partly inside the ring; the cap is applied to the whole plot to be safe.',
  materialsRule: 'Within 300 m of Victory Monument: cream walls, dark grey roofs, no reflective cladding.',
  retailOff: 'Applies only to stores selling many kinds of everyday goods. Toggle it on in the programme if yours does.',
  retailUnchecked: 'Also needs: 200 m from a junction, 500 m from temples, schools and hospitals, and an EIA or traffic plan.',
  retailBelowThreshold: 'Under 300 m², so the ordinance doesn’t apply.',
  frontSpaceExempt: 'Exempt: the building faces the road within 20 m along more than 1/8 of its perimeter.',
  heightFromWiderRoad: 'Taken from the wider road (MR 55 cl. 45 or 46).',
  heightFromAllRoads: 'Lowest plane of all frontage roads (conservative).',
  noFrontage: 'No frontage road marked.',
}

export const UNITS = {
  m: (v: number) => `${v.toFixed(1)} m`,
  m2: (v: number) => `${Math.round(v).toLocaleString()} m²`,
  ratio: (v: number) => v.toFixed(2),
  spaces: (v: number) => `${Math.round(v)} spaces`,
  rooms: (v: number) => `${Math.round(v)} rooms`,
  share: (v: number) => `${Math.round(v * 100)}%`,
}

export const MAP = {
  legendEnvelope: 'Envelope (what the rules allow)',
  legendDesign: 'Selected design',
  legendContext: 'Existing buildings',
  heightSources: { o: 'OSM height', f: 'OSM floors × 3.2 m', g: 'Google Open Buildings 2.5D', a: 'GlobalBuildingAtlas', d: 'No data, 6 m assumed' },
  attribution: 'Buildings: OSM, Google Open Buildings 2.5D (CC BY 4.0), GlobalBuildingAtlas. Zoning: BMA BCP 2556.',
}
