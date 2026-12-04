import { Map as MapLibreMap, NavigationControl, setWorkerUrl } from 'maplibre-gl'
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
import { COLORS } from './colors'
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
  envelope: { origin: LngLat; volumes: EnvelopeVolume[]; opacity: number } | null
  onPlot: (plot: LngLat[] | null) => void
}

const closed = (ring: LngLat[]) => [...ring, ring[0]]

export function MapView({ data, area, plot, drawToken, clearToken, edges, masses, envelope, onPlot }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const drawRef = useRef<TerraDraw | null>(null)
  const layerRef = useRef<EnvelopeLayer | null>(null)
  const onPlotRef = useRef(onPlot)
  const [ready, setReady] = useState(false)
  const [buildingCount, setBuildingCount] = useState(0)
  useEffect(() => {
    onPlotRef.current = onPlot
  }, [onPlot])

  useEffect(() => {
    const map = new MapLibreMap({
      container: container.current!, style: STYLE_URL, center: area.centroid, zoom: 16.4, pitch: 55, bearing: -20,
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
          new TerraDrawPolygonMode(),
          new TerraDrawSelectMode({
            flags: { polygon: { feature: { draggable: false, coordinates: { draggable: true, midpoints: true, deletable: true } } } },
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
        draw.setMode('select')
        draw.selectFeature(id)
        emit()
      })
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
  }, [ready, plot])

  useEffect(() => {
    if (!ready || drawToken === 0) return
    drawRef.current!.clear()
    drawRef.current!.setMode('polygon')
  }, [ready, drawToken])

  useEffect(() => {
    if (!ready || clearToken === 0) return
    drawRef.current!.clear()
    drawRef.current!.setMode('select')
    onPlotRef.current(null)
  }, [ready, clearToken])

  useEffect(() => {
    if (!ready) return
    mapRef.current!.flyTo({ center: area.centroid, zoom: 16.4, essential: true })
    let cancelled = false
    loadBuildings(area.area).then((c) => {
      if (cancelled) return
      ;(mapRef.current!.getSource('context') as GeoJSONSource).setData(c)
      setBuildingCount(c.features.length)
    })
    return () => {
      cancelled = true
    }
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
    layerRef.current!.setVolumes(envelope?.origin ?? null, envelope?.volumes ?? [], envelope?.opacity ?? 0)
  }, [ready, envelope])

  return <div ref={container} className="map" data-testid="map" />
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
