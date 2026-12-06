import type { View } from '../app/urlState'
import { CHECK_LABEL, DESIGN_NAMES, NOTE, RESULTS, STATUS_LABEL, UNITS } from '../constants/copy'
import type { PlotAnalysis } from '../data/plotSite'
import type { DesignContext } from '../designs/generate'
import { edgeSetbacks } from '../envelope/envelope'
import { signedArea } from '../geo/polygon'
import { MAX_FAR, MIN_OSR, MR33_BOUNDARY_M } from '../rules/constants'
import type { BuildingType, Check, Design } from '../rules/types'

interface Props {
  analysis: PlotAnalysis | null
  result: { ctx: DesignContext | null; designs: Design[] } | null
  failed: boolean
  view: View
  type: BuildingType
  onView: (v: View) => void
}

const formatValue = (v: number, unit: Check['unit']) => (unit ? UNITS[unit](v) : String(v))

function Row({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return (
    <div className={`row ${className}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function RulesSummary({ ctx, analysis }: { ctx: DesignContext; analysis: PlotAnalysis }) {
  const { input } = ctx
  const plotArea = ctx.plotArea
  // Nested caps: only the lowest one binds
  const cap = input.heightCaps.reduce<(typeof input.heightCaps)[number] | null>((low, c) => (!low || c.maxHeightM < low.maxHeightM ? c : low), null)
  const overlays = [
    ...(cap ? [RESULTS.overlayCap(cap.maxHeightM, cap.partial)] : []),
    ...input.frontages.filter((f) => f.band).map((f) => RESULTS.overlayBand(f.edge, f.band!.maxHeightM)),
  ]
  const roadEdges = new Set(input.frontages.map((f) => f.edge))
  const low = edgeSetbacks(input, false)
  const lowRoads = low.flatMap((m, i) => (roadEdges.has(i) ? [RESULTS.setbackEdge(i, m)] : []))
  const lowOther = low.filter((_, i) => !roadEdges.has(i))
  const viaRoad = ctx.limit.viaRoadM
  const viaRoadConfirmed = !!viaRoad && input.frontages.some((f) => f.widthM >= viaRoad && f.widthConfirmed && f.onwardConfirmed)
  const setbacksLow = [...lowRoads, ...(lowOther.length ? [RESULTS.setbackOthers(Math.max(...lowOther))] : [])].join(' · ')
  return (
    <section aria-label={RESULTS.rulesHeading}>
      <h2>{RESULTS.rulesHeading}</h2>
      <dl className="rules">
        <Row label={RESULTS.plotArea} value={UNITS.m2(plotArea)} />
        <Row label={RESULTS.maxFloorArea} value={UNITS.m2(plotArea * MAX_FAR)} />
        <Row label={RESULTS.openSpace} value={RESULTS.openSpaceValue(plotArea * MAX_FAR * MIN_OSR)} />
        <Row label={RESULTS.setbacks} value={`${RESULTS.setbacksLow(setbacksLow)}. ${RESULTS.setbacksHigh(MR33_BOUNDARY_M)}`} />
        <Row label={RESULTS.heightControl} value={`${RESULTS.heightControlValue}${ctx.control.note ? `. ${NOTE[ctx.control.note]}` : ''}`} />
        <Row label={RESULTS.useLimit} value={RESULTS.useLimitValue(ctx.limit.maxGfaM2, ctx.limit.viaRoadM, viaRoadConfirmed)} />
        <Row
          label={RESULTS.station}
          value={input.station ? RESULTS.stationValue(input.station.name, input.station.distanceM, input.station.fromPlatform) : RESULTS.noStation}
        />
        <Row label={RESULTS.overlays} value={overlays.length ? overlays.join(' · ') : RESULTS.noOverlay} />
      </dl>
      {analysis.input.nearZoneEdge && <p className="hint warn">{NOTE.nearZoneEdge}</p>}
    </section>
  )
}

function DesignCard({ design, plotArea, type, selected, onSelect }: {
  design: Design; plotArea: number; type: BuildingType; selected: boolean; onSelect: () => void
}) {
  const name = DESIGN_NAMES[design.kind]
  const aboveGround = design.masses.reduce((sum, m) => sum + Math.abs(signedArea(m.ring)) * m.floors, 0)
  const count = (s: Check['status']) => design.checks.filter((c) => c.status === s).length
  const graded = design.checks.filter((c) => c.status !== 'info').length
  const fails = count('fail')
  const units = type === 'office' || type === 'retail' ? UNITS.m2(design.netM2) : String(design.units)
  return (
    <button type="button" className={`design-card ${selected ? 'selected' : ''}`} aria-pressed={selected} onClick={onSelect}>
      <span className="design-title">
        <strong>{design.id}</strong> {name.title}
      </span>
      <span className="hint">{name.blurb}</span>
      {design.reason ? (
        <span className="status-fail">{`${RESULTS.doesNotFit}: ${RESULTS.reason[design.reason]}`}</span>
      ) : (
        <>
          <dl className="metrics">
            <Row label={RESULTS.metrics.floorArea} value={UNITS.m2(design.gfaM2)} />
            <Row label={RESULTS.metrics.split} value={RESULTS.metrics.splitValue(aboveGround, design.gfaM2 - aboveGround, design.basementLevels)} />
            <Row label={RESULTS.metrics.far} value={UNITS.ratio(design.gfaM2 / plotArea)} />
            <Row label={RESULTS.metrics.height} value={UNITS.m(design.heightM)} />
            <Row label={RESULTS.metrics.floors} value={String(design.floors)} />
            <Row label={RESULTS.metrics.units(type)} value={units} />
            <Row label={RESULTS.metrics.parking} value={UNITS.spaces(design.parkingProvided)} />
            {design.limitedBy && <Row className="limited-by" label={RESULTS.metrics.limitedBy} value={RESULTS.limitReasons[design.limitedBy]} />}
          </dl>
          <span className="counts">
            <span className="status-pass">{RESULTS.passCount(count('pass'), graded)}</span>
            {count('confirm') + count('warn') > 0 && <span className="status-confirm">{RESULTS.confirmCount(count('confirm') + count('warn'))}</span>}
            {fails > 0 && <span className="status-fail">{RESULTS.failCount(fails)}</span>}
          </span>
        </>
      )}
    </button>
  )
}

function Checklist({ design }: { design: Design }) {
  return (
    <section aria-label={RESULTS.checklistHeading(design.id)}>
      <h2>{RESULTS.checklistHeading(design.id)}</h2>
      <ul className="checklist">
        {design.checks.map((c) => (
          <li key={c.id} className={`check-row status-${c.status}`}>
            <span className="badge">{STATUS_LABEL[c.status]}</span>
            <div>
              <div className="check-head">
                <span>{CHECK_LABEL[c.id]}</span>
                <span className="clause">{c.clause}</span>
              </div>
              {c.value !== undefined && (
                <div className="check-value">
                  {formatValue(c.value, c.unit)}
                  {c.limit !== undefined && ` · ${RESULTS.limit} ${formatValue(c.limit, c.unit)}`}
                </div>
              )}
              {c.note && <p className="hint">{NOTE[c.note]}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ResultsPanel({ analysis, result, failed, view, type, onView }: Props) {
  let body
  if (failed) {
    body = <p className="notice">{RESULTS.analysisError}</p>
  } else if (!analysis) {
    body = (
      <div className="empty">
        <h2>{RESULTS.emptyTitle}</h2>
        <p>{RESULTS.emptyBody}</p>
      </div>
    )
  } else if (analysis.problem) {
    body = <p className="notice">{RESULTS[analysis.problem]}</p>
  } else if (!analysis.input.inZone) {
    const partly = analysis.zoneShare > 0.02
    body = <p className="notice">{partly ? RESULTS.straddlesZone(analysis.zoneShare) : RESULTS.outsideZone(analysis.zone)}</p>
  } else if (!result?.ctx) {
    body = <p className="notice">{RESULTS.noFrontage}</p>
  } else {
    const plotArea = result.ctx.plotArea
    const selected = view === 'envelope' ? null : result.designs.find((d) => d.id === view)
    body = (
      <>
        {analysis.roadThrough && <p className="notice">{RESULTS.roadThrough}</p>}
        <RulesSummary ctx={result.ctx} analysis={analysis} />
        {!result.ctx.highRise.ok && <p className="notice info">{RESULTS.lowRiseOnly[result.ctx.highRise.why]}</p>}
        <section aria-label={RESULTS.designsHeading}>
          <div className="section-head">
            <h2>{RESULTS.designsHeading}</h2>
            <button type="button" className={view === 'envelope' ? 'selected' : ''} aria-pressed={view === 'envelope'} onClick={() => onView('envelope')}>
              {RESULTS.showEnvelope}
            </button>
          </div>
          <div className="design-cards">
            {result.designs.map((d) => (
              <DesignCard key={d.id} design={d} plotArea={plotArea} type={type} selected={d.id === view} onSelect={() => onView(d.id)} />
            ))}
          </div>
        </section>
        {selected ? <Checklist design={selected} /> : <p className="hint">{RESULTS.pickDesign}</p>}
        <p className="hint">{RESULTS.assumptions}</p>
      </>
    )
  }
  return (
    <aside className="panel panel-right" aria-label={RESULTS.panelLabel}>
      {body}
    </aside>
  )
}
