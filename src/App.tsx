import { useEffect, useMemo, useState } from 'react'
import './App.css'
import { decodeState, encodeState } from './app/urlState'
import type { AppState, View } from './app/urlState'
import { APP, MAP } from './constants/copy'
import { analysePlot } from './data/plotSite'
import type { FrontageOverride } from './data/plotSite'
import { loadSiteData } from './data/siteData'
import type { SiteData } from './data/siteData'
import { generateDesigns } from './designs/generate'
import { heightLimitAt } from './envelope/envelope'
import type { LngLat, Vec } from './geo/types'
import { HIGH_RISE_M } from './rules/constants'
import { DEFAULT_DETAILS } from './rules/program'
import type { BuildingType, TypeDetails } from './rules/types'
import { InputsPanel } from './ui/InputsPanel'
import { ResultsPanel } from './ui/ResultsPanel'
import { ENVELOPE_COLORS } from './map/colors'
import { MapView } from './map/MapView'
import type { MassView } from './map/MapView'

// Display ceiling for the envelope on wide roads, where the 2:1 plane rises far above any design
const ENVELOPE_DISPLAY_MAX_M = 250
const ENVELOPE_OPACITY = { envelope: 0.28, design: 0.07 }

export default function App() {
  const [data, setData] = useState<SiteData | null>(null)
  const [failed, setFailed] = useState(false)
  const [state, setState] = useState<AppState>(() => decodeState(window.location.hash))
  const [drawToken, setDrawToken] = useState(0)
  const [clearToken, setClearToken] = useState(0)
  const [drawing, setDrawing] = useState(false)
  const [hoverEdge, setHoverEdge] = useState<number | null>(null)

  useEffect(() => {
    loadSiteData().then(setData, () => setFailed(true))
  }, [])

  useEffect(() => {
    window.history.replaceState(null, '', `#${encodeState(state)}`)
  }, [state])

  // Plot analysis and the three generators run a grid search, so only redo them when inputs change.
  // A geometry failure on an odd outline shows a message instead of taking the page down.
  const computed = useMemo(() => {
    if (!data || !state.plot) return { analysis: null, result: null, plotFailed: false }
    try {
      const analysis = analysePlot(state.plot, data, state.type, state.details, state.overrides)
      const result = analysis.input.inZone && !analysis.problem ? generateDesigns(analysis.input) : null
      return { analysis, result, plotFailed: false }
    } catch (err) {
      console.error(err)
      return { analysis: null, result: null, plotFailed: true }
    }
  }, [data, state.plot, state.type, state.details, state.overrides])
  const { analysis, result, plotFailed } = computed

  const view = state.view
  const design = view === 'envelope' ? null : result?.designs.find((d) => d.id === view) ?? null
  const masses: MassView[] = useMemo(
    () => (design && analysis ? design.masses.map((m) => ({ ...m, ring: m.ring.map(analysis.frame.toLngLat) })) : []),
    [design, analysis],
  )
  const envelope = useMemo(() => {
    const ctx = result?.ctx
    if (!ctx || !analysis) return null
    const cap = (limit: number) => (p: Vec) => Math.min(limit, heightLimitAt(ctx.input, ctx.control, p))
    return {
      origin: analysis.frame.origin,
      // Where no high-rise is allowed, the low-rise volume is the whole envelope
      volumes: [
        ...(ctx.highRise.ok ? [{ footprint: ctx.highFoot, heightAt: cap(ENVELOPE_DISPLAY_MAX_M), color: ENVELOPE_COLORS.high }] : []),
        { footprint: ctx.lowFoot, heightAt: cap(HIGH_RISE_M), color: ENVELOPE_COLORS.low },
      ],
    }
  }, [result, analysis])
  const edges = useMemo(() => {
    if (!analysis) return null
    const frontages = analysis.input.frontages
    return {
      plot: analysis.plot,
      frontage: frontages.map((f) => f.edge),
      labels: analysis.edges.map((e) => {
        const f = frontages.find((fr) => fr.edge === e.index)
        return MAP.edgeLabel(e.index + 1, e.road?.name ?? null, f ? f.widthM : null)
      }),
    }
  }, [analysis])
  const envelopeOpacity = view === 'envelope' ? ENVELOPE_OPACITY.envelope : ENVELOPE_OPACITY.design

  if (failed) return <div className="splash">{APP.loadError}</div>
  if (!data) return <div className="splash">{APP.loading}</div>

  const area = data.areas[Math.min(state.area, data.areas.length - 1)]
  const update = (patch: Partial<AppState>) => setState((s) => ({ ...s, ...patch }))
  const setPlot = (plot: LngLat[] | null) =>
    setState((s) => ({ ...s, plot, overrides: plot && s.plot?.length === plot.length ? s.overrides : {} }))
  const setType = (type: BuildingType) => update({ type, details: { ...DEFAULT_DETAILS[type] } })
  const setDetails = (patch: Partial<TypeDetails>) => setState((s) => ({ ...s, details: { ...s.details, ...patch } }))
  const setOverride = (edge: number, patch: Partial<FrontageOverride>) =>
    setState((s) => {
      const current = s.overrides[edge] ?? { enabled: analysis?.input.frontages.some((f) => f.edge === edge) ?? false }
      return { ...s, overrides: { ...s.overrides, [edge]: { ...current, ...patch } } }
    })

  return (
    <div className="app">
      <header className="app-header">
        <h1>{APP.title}</h1>
        <p>{APP.subtitle}</p>
        <a href="https://github.com/naeemdadi/bangkok-envelope/blob/main/research/bangkok-rules.md" target="_blank" rel="noreferrer">{APP.sourcesLink}</a>
      </header>
      <InputsPanel
        areas={data.areas} selectedArea={area.area} state={state} analysis={analysis} drawing={drawing}
        onArea={(a) => {
          // A plot belongs to the area it was drawn in
          update({ area: a })
          if (state.plot) setClearToken((n) => n + 1)
        }} onType={setType} onDetails={setDetails} onOverride={setOverride}
        onHoverEdge={setHoverEdge} onDraw={() => setDrawToken((n) => n + 1)} onClear={() => setClearToken((n) => n + 1)}
      />
      <main className="map-wrap">
        <MapView
          data={data} area={area} plot={state.plot} drawToken={drawToken} clearToken={clearToken}
          edges={edges} masses={masses} envelope={envelope} envelopeOpacity={envelopeOpacity} hoverEdge={hoverEdge} designKey={design ? `${design.id}-${design.kind}-${state.type}` : null} onPlot={setPlot} onDrawing={setDrawing}
        />
      </main>
      <ResultsPanel
        analysis={analysis} result={result} failed={plotFailed} view={view} type={state.type}
        onView={(v: View) => update({ view: v })}
      />
    </div>
  )
}
