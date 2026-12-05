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
}

export interface MassView {
  ring: LngLat[]
  base: number
  top: number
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
  onPlot: (plot: LngLat[] | null) => void
  onDrawing: (drawing: boolean) => void
}

const AREA_ZOOM = 16.4
const FIT_PADDING = 80

const closed = (ring: LngLat[]) => [...ring, ring[0]]

function plotBounds(plot: LngLat[]) {
  return plot.reduce((b, p) => b.extend(p), new LngLatBounds(plot[0], plot[0]))
}

export function MapView({ data, area, plot, drawToken, clearToken, edges, masses, envelope, envelopeOpacity, onPlot, onDrawing }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const drawRef = useRef<TerraDraw | null>(null)
  const layerRef = useRef<EnvelopeLayer | null>(null)
  const onPlotRef = useRef(onPlot)
  const onDrawingRef = useRef(onDrawing)
  const [ready, setReady] = useState(false)
  const [buildingCount, setBuildingCount] = useState(0)
  useEffect(() => {
    onPlotRef.current = onPlot
    onDrawingRef.current = onDrawing
  }, [onPlot, onDrawing])

  useEffect(() => {
    const map = new MapLibreMap({
      container: container.current!, style: STYLE_URL, center: area.centroid, zoom: AREA_ZOOM, pitch: 55, bearing: -20,
      maxPitch: 80, attributionControl: { customAttribution: MAP.attribution },
    })
    mapRef.current = map
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right')
    map.on('load', () => {
      addStaticLayers(map, data)
      const layer = new EnvelopeLayer()
      layerRef.current = layer
      map.addLayer(layer)

      const draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        modes: [
          new TerraDrawPolygonMode({ styles: { outlineColor: '#1f2937', outlineWidth: 1.5, outlineOpacity: 0.6, fillOpacity: 0.06 } }),
          new TerraDrawSelectMode({
            flags: { polygon: { feature: { draggable: false, coordinates: { draggable: true, midpoints: true, deletable: true } } } },
            // Faint outline so our own edge layer (road edges in amber) reads through it
            styles: { selectedPolygonOutlineColor: '#1f2937', selectedPolygonOutlineWidth: 1, selectedPolygonOutlineOpacity: 0.4, selectedPolygonFillOpacity: 0.05 },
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
    mapRef.current!.fitBounds(plotBounds(plot), { padding: FIT_PADDING, maxZoom: 18, pitch: 55, duration: 0 })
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
    const src = mapRef.current!.getSource('plot-edges') as GeoJSONSource
    if (!edges) {
      src.setData(EMPTY)
      return
    }
    const ring = edges.plot
    src.setData({
      type: 'FeatureCollection',
      features: ring.map((a, i) => {
        const b = ring[(i + 1) % ring.length]
        return {
          type: 'Feature' as const,
          geometry: { type: 'LineString' as const, coordinates: [a, b] },
          properties: { frontage: edges.frontage.includes(i), label: String(i + 1) },
        }
      }),
    })
  }, [ready, edges])

  useEffect(() => {
    if (!ready) return
    ;(mapRef.current!.getSource('masses') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: masses.map((m) => ({
        type: 'Feature' as const,
        geometry: { type: 'Polygon' as const, coordinates: [closed(m.ring)] },
        properties: { base: m.base, top: m.top, color: COLORS[m.use as keyof typeof COLORS] ?? COLORS.block },
      })),
    })
  }, [ready, masses])

  useEffect(() => {
    if (!ready) return
    layerRef.current!.setVolumes(envelope?.origin ?? null, envelope?.volumes ?? [])
  }, [ready, envelope])

  useEffect(() => {
    if (ready) layerRef.current!.setOpacity(envelopeOpacity)
  }, [ready, envelopeOpacity])

  return (
    <>
      <div ref={container} className="map" data-testid="map" />
      <Legend />
    </>
  )
}

function Legend() {
  const items = [
    { color: ENVELOPE_COLORS.high, label: MAP.legendHigh, kind: 'fill' },
    { color: ENVELOPE_COLORS.low, label: MAP.legendLow, kind: 'fill' },
    { color: COLORS.frontage, label: MAP.legendFrontage, kind: 'line' },
    { color: COLORS.edge, label: MAP.legendEdge, kind: 'line' },
    { color: COLORS.tower, label: MAP.legendDesign, kind: 'fill' },
    { color: COLORS.context, label: MAP.legendContext, kind: 'fill' },
  ]
  return (
    <div className="legend" role="group" aria-label={MAP.legendTitle}>
      {items.map((i) => (
        <span key={i.label} className="legend-item">
          <span className={`swatch swatch-${i.kind}`} style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

function addStaticLayers(map: MapLibreMap, data: SiteData) {
  // Hide the basemap's own flat building footprints; ours are extruded
  for (const layer of map.getStyle().layers ?? []) if (layer.id.includes('building')) map.setLayoutProperty(layer.id, 'visibility', 'none')

  map.addSource('zones', { type: 'geojson', data: data.zones })
  const isY10: ExpressionSpecification = ['==', ['get', 'zone'], 'ย.10']
  map.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones', paint: { 'fill-color': ['case', isY10, COLORS.y10, COLORS.otherZone], 'fill-opacity': ['case', isY10, 0.14, 0.04] } })
  map.addLayer({ id: 'zones-line', type: 'line', source: 'zones', paint: { 'line-color': ['case', isY10, COLORS.y10, COLORS.otherZone], 'line-width': ['case', isY10, 2, 0.8], 'line-opacity': 0.8 } })
  map.addLayer({ id: 'zones-label', type: 'symbol', source: 'zones', layout: { 'text-font': LABEL_FONT, 'text-field': ['get', 'zone'], 'text-size': 12, 'symbol-placement': 'point' }, paint: { 'text-color': '#5b4636', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } })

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
  map.addLayer({ id: 'context', type: 'fill-extrusion', source: 'context', paint: { 'fill-extrusion-color': COLORS.context, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.85 } })

  map.addSource('masses', { type: 'geojson', data: EMPTY })
  map.addLayer({ id: 'masses', type: 'fill-extrusion', source: 'masses', paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'top'], 'fill-extrusion-opacity': 0.95 } })

  map.addSource('plot-edges', { type: 'geojson', data: EMPTY })
  map.addLayer({ id: 'plot-edges', type: 'line', source: 'plot-edges', paint: { 'line-color': ['case', ['get', 'frontage'], COLORS.frontage, COLORS.edge], 'line-width': ['case', ['get', 'frontage'], 5, 2] } })
  map.addLayer({ id: 'plot-edge-labels', type: 'symbol', source: 'plot-edges', layout: { 'text-font': LABEL_FONT, 'text-field': ['get', 'label'], 'text-size': 13, 'symbol-placement': 'line-center', 'text-allow-overlap': true }, paint: { 'text-color': '#fff', 'text-halo-color': COLORS.edge, 'text-halo-width': 3 } })
}
