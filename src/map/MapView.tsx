import { LngLatBounds, Map as MapLibreMap, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { ExpressionSpecification, GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState } from 'react'
import { TerraDraw, TerraDrawPolygonMode, TerraDrawSelectMode } from 'terra-draw'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'
import { MAP } from '../constants/copy'
import { loadBuildings } from '../data/siteData'
import type { AreaInfo, SiteData } from '../data/siteData'
import { pointInRing } from '../geo/polygon'
import type { LngLat, Vec } from '../geo/types'
import { COLORS, ENVELOPE_COLORS } from './colors'
import { EnvelopeLayer } from './envelopeLayer'
import type { EnvelopeVolume } from './envelopeLayer'

// MapLibre 6 looks for its worker next to its own module, which Vite moves; hand it a bundled worker
setWorkerUrl(workerUrl)

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
const LABEL_FONT = ['Noto Sans Regular']
const EMPTY = { type: 'FeatureCollection' as const, features: [] }

export interface PlotEdgeView {
  plot: LngLat[]
  frontage: number[]
  labels: string[]
}

export interface MassView {
  ring: LngLat[]
  base: number
  top: number
  floors: number
  use: string
}

interface Props {
  data: SiteData
  area: AreaInfo
  plot: LngLat[] | null
  drawToken: number
  clearToken: number
  edges: PlotEdgeView | null
  masses: MassView[]
  envelope: { origin: LngLat; volumes: EnvelopeVolume[] } | null
  envelopeOpacity: number
  hoverEdge: number | null
  designKey: string | null
  onPlot: (plot: LngLat[] | null) => void
  onDrawing: (drawing: boolean) => void
}

const AREA_ZOOM = 16.4
const FIT_PADDING = { top: 70, right: 60, bottom: 200, left: 60 }
const VIEW_3D = { pitch: 55, bearing: -20 }
const EDGE_LABEL_OFFSET_M = 9
const FLOOR_GAP_M = 0.5
const CONTEXT_OPACITY = { idle: 0.92, focus: 0.6 }
const GROW_MS = 800
const ZONE_LABEL_MAX_ZOOM = 16
const CAMERA_MS = 900
const STOREY_M = 3.2
const TOOLTIP_OFFSET_PX = 14
const CONTEXT_RAMP: ExpressionSpecification = [
  'interpolate', ['linear'], ['get', 'h'],
  0, '#f1e7d6', 12, '#e8dccb', 30, '#d5d6d6', 70, '#b3bcc8', 150, '#8f9cb0',
]
const CONTEXT_RAMP_CSS = 'linear-gradient(90deg, #f1e7d6, #d5d6d6, #8f9cb0)'
const SKY = {
  'sky-color': '#bcd6ee', 'horizon-color': '#f3eee6', 'fog-color': '#f1ede6',
  'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.8, 'fog-ground-blend': 0.25,
}

interface Hover { x: number; y: number; flip: boolean; title: string; lines: string[] }
const METRES_PER_DEG_LAT = 110_540
const METRES_PER_DEG_LNG_EQUATOR = 111_320

const closed = (ring: LngLat[]) => [...ring, ring[0]]

function plotBounds(plot: LngLat[]) {
  return plot.reduce((b, p) => b.extend(p), new LngLatBounds(plot[0], plot[0]))
}

// Small-area equirectangular metres; plenty for one plot
function localMetres(ring: LngLat[]) {
  const kx = METRES_PER_DEG_LNG_EQUATOR * Math.cos((ring[0][1] * Math.PI) / 180)
  const ky = METRES_PER_DEG_LAT
  const local = ring.map(([lng, lat]) => [lng * kx, lat * ky])
  const twiceArea = local.reduce((s, a, i) => {
    const b = local[(i + 1) % local.length]
    return s + a[0] * b[1] - b[0] * a[1]
  }, 0)
  return { kx, ky, local, twiceArea }
}

// Edge midpoints moved a few metres outside the plot, so labels clear Terra Draw's midpoint handles
function edgeLabelPoints(ring: LngLat[]): LngLat[] {
  const { kx, ky, local, twiceArea } = localMetres(ring)
  const outward = twiceArea > 0 ? 1 : -1
  return local.map((a, i) => {
    const b = local[(i + 1) % local.length]
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const len = Math.hypot(dx, dy) || 1
    const [nx, ny] = [(outward * dy) / len, (-outward * dx) / len]
    return [((a[0] + b[0]) / 2 + nx * EDGE_LABEL_OFFSET_M) / kx, ((a[1] + b[1]) / 2 + ny * EDGE_LABEL_OFFSET_M) / ky]
  })
}

// One extrusion per storey, alternating shade with a thin gap, so floors can be counted on the map
function floorSlabs(masses: MassView[]) {
  return masses.flatMap((m) => {
    const floors = Math.max(1, m.floors)
    const h = (m.top - m.base) / floors
    const color = COLORS[m.use as keyof typeof COLORS] ?? COLORS.block
    const alt = COLORS[`${m.use}Alt` as keyof typeof COLORS] ?? color
    const footprintM2 = Math.round(Math.abs(localMetres(m.ring).twiceArea) / 2)
    return Array.from({ length: floors }, (_, i) => ({
      type: 'Feature' as const,
      geometry: { type: 'Polygon' as const, coordinates: [closed(m.ring)] },
      properties: {
        base: m.base + i * h, top: m.base + (i + 1) * h - Math.min(FLOOR_GAP_M, h / 4), color: i % 2 ? alt : color,
        use: m.use, floors, heightM: m.top - m.base, footprintM2,
      },
    }))
  })
}

export function MapView({ data, area, plot, drawToken, clearToken, edges, masses, envelope, envelopeOpacity, hoverEdge, designKey, onPlot, onDrawing }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const drawRef = useRef<TerraDraw | null>(null)
  const layerRef = useRef<EnvelopeLayer | null>(null)
  const onPlotRef = useRef(onPlot)
  const onDrawingRef = useRef(onDrawing)
  const [ready, setReady] = useState(false)
  const [buildingCount, setBuildingCount] = useState(0)
  const [topView, setTopView] = useState(false)
  const [hover, setHover] = useState<Hover | null>(null)
  useEffect(() => {
    onPlotRef.current = onPlot
    onDrawingRef.current = onDrawing
  }, [onPlot, onDrawing])

  useEffect(() => {
    const map = new MapLibreMap({
      container: container.current!, style: STYLE_URL, center: area.centroid, zoom: AREA_ZOOM, ...VIEW_3D,
      maxPitch: 80, attributionControl: { customAttribution: MAP.attribution },
    })
    mapRef.current = map
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right')
    // Start once the style is parsed, not on 'load', which also waits for every basemap tile
    map.once('style.load', () => {
      addStaticLayers(map, data)
      const layer = new EnvelopeLayer()
      layerRef.current = layer
      // Under the plot edges and their labels, so the translucent volumes don't hide them
      map.addLayer(layer, 'plot-edges-casing')

      const draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        modes: [
          new TerraDrawPolygonMode({ styles: { outlineColor: '#1f2937', outlineWidth: 1.5, outlineOpacity: 0.6, fillOpacity: 0.06 } }),
          new TerraDrawSelectMode({
            flags: { polygon: { feature: { draggable: false, coordinates: { draggable: true, midpoints: true, deletable: true } } } },
            // Faint outline so our own edge layer (road edges in amber) reads through it
            styles: {
              selectedPolygonOutlineColor: '#1f2937', selectedPolygonOutlineWidth: 1, selectedPolygonOutlineOpacity: 0.4, selectedPolygonFillOpacity: 0.05,
              selectionPointWidth: 5, selectionPointColor: '#ffffff', selectionPointOutlineColor: '#1f2937', selectionPointOutlineWidth: 2,
              midPointWidth: 3, midPointColor: '#ffffff', midPointOutlineColor: '#6b7280', midPointOutlineWidth: 1,
            },
          }),
        ],
      })
      draw.start()
      let frame = 0
      const emit = () => {
        const feature = draw.getSnapshot().find((f) => f.geometry.type === 'Polygon')
        const ring = feature ? (feature.geometry.coordinates as LngLat[][])[0] : null
        onPlotRef.current(ring && ring.length >= 4 ? ring.slice(0, -1) : null)
      }
      draw.on('finish', (id, ctx) => {
        if (ctx.mode !== 'polygon') return
        // The previous plot stays on screen while drawing and is replaced only once the new one closes
        const old = draw.getSnapshot().filter((f) => f.id !== id).map((f) => f.id!)
        if (old.length) draw.removeFeatures(old)
        draw.setMode('select')
        draw.selectFeature(id)
        onDrawingRef.current(false)
        emit()
      })
      const onKey = (e: KeyboardEvent) => {
        if (e.key !== 'Escape' || draw.getMode() !== 'polygon') return
        draw.setMode('select')
        const kept = draw.getSnapshot().find((f) => f.geometry.type === 'Polygon')
        if (kept) draw.selectFeature(kept.id!)
        onDrawingRef.current(false)
      }
      window.addEventListener('keydown', onKey)
      map.once('remove', () => window.removeEventListener('keydown', onKey))
      draw.on('change', () => {
        if (draw.getMode() !== 'select' || frame) return
        frame = requestAnimationFrame(() => {
          frame = 0
          emit()
        })
      })
      map.on('mousemove', (e) => {
        if (draw.getMode() === 'polygon') return setHover(null)
        const f = map.queryRenderedFeatures(e.point, { layers: ['masses', 'context'] })[0]
        const flip = e.point.x > map.getContainer().clientWidth / 2
        setHover(f ? { x: e.point.x, y: e.point.y, flip, ...describe(f.layer.id, f.properties) } : null)
      })
      map.on('mouseout', () => setHover(null))
      drawRef.current = draw
      setReady(true)
    })
    return () => {
      drawRef.current?.stop()
      map.remove()
    }
    // Created once on purpose: area, plot and data changes are applied by the effects below
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Load a plot from the URL once, as an editable feature
  const seeded = useRef(false)
  useEffect(() => {
    const draw = drawRef.current
    if (!ready || !draw || seeded.current) return
    seeded.current = true
    if (!plot) return
    const id = draw.getFeatureId()
    draw.addFeatures([{ id, type: 'Feature', geometry: { type: 'Polygon', coordinates: [closed(plot)] }, properties: { mode: 'polygon' } }])
    draw.setMode('select')
    draw.selectFeature(id)
    mapRef.current!.fitBounds(plotBounds(plot), { padding: FIT_PADDING, maxZoom: 18, ...VIEW_3D, duration: 0 })
  }, [ready, plot])

  useEffect(() => {
    if (!ready || drawToken === 0) return
    drawRef.current!.setMode('polygon')
    onDrawingRef.current(true)
  }, [ready, drawToken])

  useEffect(() => {
    if (!ready || clearToken === 0) return
    drawRef.current!.clear()
    drawRef.current!.setMode('select')
    onDrawingRef.current(false)
    onPlotRef.current(null)
  }, [ready, clearToken])

  // The first run keeps the view on a plot loaded from a link; later area changes fly to the area
  const firstArea = useRef(true)
  useEffect(() => {
    if (!ready) return
    if (!(firstArea.current && plot)) mapRef.current!.flyTo({ center: area.centroid, zoom: AREA_ZOOM, essential: true })
    firstArea.current = false
    let cancelled = false
    loadBuildings(area.area).then((c) => {
      if (cancelled) return
      ;(mapRef.current!.getSource('context') as GeoJSONSource).setData(c)
      setBuildingCount(c.features.length)
    })
    return () => {
      cancelled = true
    }
    // Only an area change should move the camera, not plot edits
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, area])

  // Hide existing buildings standing on the plot; the design replaces them
  useEffect(() => {
    if (!ready) return
    const map = mapRef.current!
    if (!plot || buildingCount === 0) {
      map.setFilter('context', null)
      return
    }
    loadBuildings(area.area).then((c) => {
      const hidden = c.features
        .filter((f) => {
          const ring = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : null
          if (!ring) return false
          const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length
          const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length
          return pointInRing([cx, cy] as Vec, plot as Vec[])
        })
        .map((f) => f.properties.i!)
      const filter: ExpressionSpecification = ['!', ['in', ['get', 'i'], ['literal', hidden]]]
      map.setFilter('context', hidden.length ? filter : null)
    })
  }, [ready, plot, area, buildingCount])

  useEffect(() => {
    if (!ready) return
    const map = mapRef.current!
    const lines = map.getSource('plot-edges') as GeoJSONSource
    const labels = map.getSource('plot-edge-labels') as GeoJSONSource
    map.setPaintProperty('context', 'fill-extrusion-opacity', edges ? CONTEXT_OPACITY.focus : CONTEXT_OPACITY.idle)
    if (!edges) {
      lines.setData(EMPTY)
      labels.setData(EMPTY)
      return
    }
    const ring = edges.plot
    lines.setData({
      type: 'FeatureCollection',
      features: ring.map((a, i) => ({
        type: 'Feature' as const,
        geometry: { type: 'LineString' as const, coordinates: [a, ring[(i + 1) % ring.length]] },
        properties: { index: i, frontage: edges.frontage.includes(i) },
      })),
    })
    labels.setData({
      type: 'FeatureCollection',
      features: edgeLabelPoints(ring).map((p, i) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: p },
        properties: { index: i, frontage: edges.frontage.includes(i), label: edges.labels[i] },
      })),
    })
  }, [ready, edges])

  useEffect(() => {
    if (!ready) return
    const map = mapRef.current!
    const hovered: ExpressionSpecification = ['==', ['get', 'index'], hoverEdge ?? -1]
    map.setPaintProperty('plot-edges', 'line-width', ['case', hovered, 9, ['get', 'frontage'], 5, 2.5])
    map.setPaintProperty('plot-edge-labels', 'text-halo-color', ['case', hovered, COLORS.accent, ['get', 'frontage'], COLORS.frontageDark, COLORS.edge])
  }, [ready, hoverEdge])

  // A newly chosen design rises from the ground and the camera frames the plot; plot edits update in place
  const shownDesign = useRef<string | null>(null)
  const growFrame = useRef(0)
  useEffect(() => {
    if (!ready) return
    const map = mapRef.current!
    ;(map.getSource('masses') as GeoJSONSource).setData({ type: 'FeatureCollection', features: floorSlabs(masses) })
    if (!designKey || designKey === shownDesign.current) {
      shownDesign.current = designKey
      return
    }
    shownDesign.current = designKey
    const grow = (k: number) => {
      map.setPaintProperty('masses', 'fill-extrusion-height', ['*', ['get', 'top'], k])
      map.setPaintProperty('masses', 'fill-extrusion-base', ['*', ['get', 'base'], k])
    }
    cancelAnimationFrame(growFrame.current)
    if (plot) map.fitBounds(plotBounds(plot), { padding: FIT_PADDING, maxZoom: 18, pitch: map.getPitch(), bearing: map.getBearing(), duration: CAMERA_MS })
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return grow(1)
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / GROW_MS)
      grow(1 - (1 - t) ** 3)
      if (t < 1) growFrame.current = requestAnimationFrame(step)
    }
    grow(0)
    growFrame.current = requestAnimationFrame(step)
    // The camera follows a design change only, not every plot edit
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, masses, designKey])

  useEffect(() => {
    if (!ready) return
    layerRef.current!.setVolumes(envelope?.origin ?? null, envelope?.volumes ?? [])
  }, [ready, envelope])

  useEffect(() => {
    if (ready) layerRef.current!.setOpacity(envelopeOpacity)
  }, [ready, envelopeOpacity])

  const setCamera = (top: boolean) => {
    setTopView(top)
    mapRef.current!.easeTo(top ? { pitch: 0, bearing: 0 } : VIEW_3D)
  }
  const fitPlot = () => {
    if (plot) mapRef.current!.fitBounds(plotBounds(plot), { padding: FIT_PADDING, maxZoom: 18, ...(topView ? { pitch: 0, bearing: 0 } : VIEW_3D) })
  }

  return (
    <>
      <div ref={container} className="map" data-testid="map" />
      {!ready && <div className="map-loading" role="status">{MAP.loading}</div>}
      {hover && (
        <div className={`map-tooltip ${hover.flip ? 'flip' : ''}`} style={{ left: hover.x + (hover.flip ? -TOOLTIP_OFFSET_PX : TOOLTIP_OFFSET_PX), top: hover.y + TOOLTIP_OFFSET_PX }}>
          <strong>{hover.title}</strong>
          {hover.lines.map((l) => <span key={l}>{l}</span>)}
        </div>
      )}
      {ready && (
        <div className="map-tools" role="group" aria-label={MAP.viewControls}>
          <button type="button" onClick={fitPlot} disabled={!plot}>{MAP.fitPlot}</button>
          <button type="button" onClick={() => setCamera(!topView)}>{topView ? MAP.view3d : MAP.topView}</button>
        </div>
      )}
      <Legend plot={!!edges} highEnvelope={!!envelope?.volumes.some((v) => v.color === ENVELOPE_COLORS.high)} lowEnvelope={!!envelope} design={masses} />
    </>
  )
}

function describe(layer: string, p: Record<string, unknown>): Omit<Hover, 'x' | 'y' | 'flip'> {
  if (layer === 'masses') {
    const floors = Number(p.floors)
    const footprint = Number(p.footprintM2)
    return {
      title: MAP.massNames[p.use as keyof typeof MAP.massNames] ?? MAP.massNames.block,
      lines: [MAP.hoverFloors(floors, Number(p.heightM)), MAP.hoverArea(footprint, footprint * floors)],
    }
  }
  const h = Number(p.h)
  return {
    title: MAP.hoverBuilding,
    lines: [MAP.hoverHeight(h, Math.max(1, Math.round(h / STOREY_M))), MAP.heightSources[p.s as keyof typeof MAP.heightSources] ?? ''],
  }
}

function Legend({ plot, highEnvelope, lowEnvelope, design }: { plot: boolean; highEnvelope: boolean; lowEnvelope: boolean; design: MassView[] }) {
  const items = [
    { color: COLORS.y10, label: MAP.legendY10, kind: 'fill', show: true },
    { color: COLORS.otherZoneWash, label: MAP.legendOtherZone, kind: 'fill', show: true },
    { color: COLORS.overlay, label: MAP.legendCap, kind: 'dash', show: true },
    { color: COLORS.planned, label: MAP.legendPlanned, kind: 'dash', show: true },
    { color: COLORS.transit, label: MAP.legendStation, kind: 'dot', show: true },
    { color: ENVELOPE_COLORS.high, label: MAP.legendHigh, kind: 'fill', show: highEnvelope },
    { color: ENVELOPE_COLORS.low, label: MAP.legendLow, kind: 'fill', show: lowEnvelope },
    { color: COLORS.frontage, label: MAP.legendFrontage, kind: 'line', show: plot },
    { color: COLORS.edge, label: MAP.legendEdge, kind: 'line', show: plot },
    { color: COLORS.tower, label: MAP.legendTower, kind: 'fill', show: design.some((m) => m.use === 'tower' || m.use === 'block') },
    { color: COLORS.podium, label: MAP.legendPodium, kind: 'fill', show: design.some((m) => m.use === 'podium' || m.use === 'parking') },
    { color: CONTEXT_RAMP_CSS, label: MAP.legendContext, kind: 'ramp', show: true },
  ]
  return (
    <details className="legend" open>
      <summary>{MAP.legendTitle}</summary>
      <div className="legend-items">
        {items.filter((i) => i.show).map((i) => (
          <span key={i.label} className="legend-item">
            <span className={`swatch swatch-${i.kind}`} style={i.kind === 'dash' ? { borderColor: i.color } : i.kind === 'ramp' ? { background: i.color } : { background: i.color, borderColor: i.color }} />
            {i.label}
          </span>
        ))}
      </div>
    </details>
  )
}

function addStaticLayers(map: MapLibreMap, data: SiteData) {
  // Hide the basemap's own flat building footprints; ours are extruded
  for (const layer of map.getStyle().layers ?? []) if (layer.id.includes('building')) map.setLayoutProperty(layer.id, 'visibility', 'none')

  map.setLight({ anchor: 'map', position: [1.4, 210, 35], intensity: 0.35, color: '#ffffff' })
  map.setSky(SKY)

  // ย.10 stays clear and outlined; every other zone gets a white wash so the drawable area stands out
  map.addSource('zones', { type: 'geojson', data: data.zones })
  const isY10: ExpressionSpecification = ['==', ['get', 'zone'], 'ย.10']
  map.addLayer({ id: 'zones-wash', type: 'fill', source: 'zones', filter: ['!', isY10], paint: { 'fill-color': COLORS.otherZoneWash, 'fill-opacity': 0.55 } })
  map.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones', filter: isY10, paint: { 'fill-color': COLORS.y10, 'fill-opacity': 0.07 } })
  map.addLayer({ id: 'zones-casing', type: 'line', source: 'zones', filter: isY10, paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.9 } })
  map.addLayer({ id: 'zones-line', type: 'line', source: 'zones', filter: isY10, paint: { 'line-color': COLORS.y10, 'line-width': 3 } })
  map.addLayer({ id: 'zones-label', type: 'symbol', source: 'zones', maxzoom: ZONE_LABEL_MAX_ZOOM, layout: { 'text-font': LABEL_FONT, 'text-field': ['get', 'zone'], 'text-size': ['case', isY10, 14, 11], 'symbol-placement': 'point' }, paint: { 'text-color': ['case', isY10, '#5b4636', '#9ca3af'], 'text-halo-color': '#fff', 'text-halo-width': 1.5 } })

  map.addSource('overlays', { type: 'geojson', data: data.overlays })
  map.addLayer({ id: 'overlays-fill', type: 'fill', source: 'overlays', filter: ['==', ['get', 'kind'], 'height_cap'], paint: { 'fill-color': COLORS.overlay, 'fill-opacity': 0.08 } })
  map.addLayer({ id: 'overlays-line', type: 'line', source: 'overlays', paint: { 'line-color': COLORS.overlay, 'line-width': 1.5, 'line-dasharray': [3, 2] } })

  map.addSource('planned', { type: 'geojson', data: data.planned })
  map.addLayer({ id: 'planned-line', type: 'line', source: 'planned', paint: { 'line-color': COLORS.planned, 'line-width': 2, 'line-dasharray': [2, 2] } })

  map.addSource('transit', { type: 'geojson', data: data.transit })
  map.addLayer({ id: 'transit-platform', type: 'line', source: 'transit', filter: ['==', ['get', 'kind'], 'platform'], paint: { 'line-color': COLORS.transit, 'line-width': 3 } })
  map.addLayer({ id: 'transit-station', type: 'circle', source: 'transit', filter: ['all', ['==', ['get', 'kind'], 'station'], ['==', ['geometry-type'], 'Point']], paint: { 'circle-color': COLORS.transit, 'circle-radius': 5, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } })
  map.addLayer({ id: 'transit-label', type: 'symbol', source: 'transit', filter: ['==', ['get', 'kind'], 'station'], layout: { 'text-font': LABEL_FONT, 'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']], 'text-size': 11, 'text-offset': [0, 1.2] }, paint: { 'text-color': COLORS.transit, 'text-halo-color': '#fff', 'text-halo-width': 1.5 } })

  map.addSource('context', { type: 'geojson', data: EMPTY })
  map.addLayer({ id: 'context', type: 'fill-extrusion', source: 'context', paint: { 'fill-extrusion-color': CONTEXT_RAMP, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': CONTEXT_OPACITY.idle } })

  map.addSource('masses', { type: 'geojson', data: EMPTY })
  map.addLayer({ id: 'masses', type: 'fill-extrusion', source: 'masses', paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'top'], 'fill-extrusion-opacity': 1 } })

  map.addSource('plot-edges', { type: 'geojson', data: EMPTY })
  map.addLayer({ id: 'plot-edges-casing', type: 'line', source: 'plot-edges', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['case', ['get', 'frontage'], 8, 5] } })
  map.addLayer({ id: 'plot-edges', type: 'line', source: 'plot-edges', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['case', ['get', 'frontage'], COLORS.frontage, COLORS.edge], 'line-width': ['case', ['get', 'frontage'], 5, 2.5] } })
  map.addSource('plot-edge-labels', { type: 'geojson', data: EMPTY })
  map.addLayer({
    id: 'plot-edge-labels', type: 'symbol', source: 'plot-edge-labels',
    layout: { 'text-font': LABEL_FONT, 'text-field': ['get', 'label'], 'text-size': 13, 'text-allow-overlap': true, 'text-ignore-placement': true },
    paint: { 'text-color': '#ffffff', 'text-halo-color': ['case', ['get', 'frontage'], COLORS.frontageDark, COLORS.edge], 'text-halo-width': 3 },
  })
}
