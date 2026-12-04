import type { View } from '../app/urlState'
import { CHECK_LABEL, DESIGN_NAMES, NOTE, RESULTS, STATUS_LABEL, UNITS } from '../constants/copy'
import type { PlotAnalysis } from '../data/plotSite'
import type { DesignContext } from '../designs/generate'
import { MAX_FAR, MIN_OSR } from '../rules/constants'
import type { BuildingType, Check, Design } from '../rules/types'

interface Props {
  analysis: PlotAnalysis | null
  result: { ctx: DesignContext | null; designs: Design[] } | null
  view: View
  type: BuildingType
  onView: (v: View) => void
}

const formatValue = (v: number, unit: Check['unit']) => (unit ? UNITS[unit](v) : String(v))

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="row">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function RulesSummary({ ctx, analysis }: { ctx: DesignContext; analysis: PlotAnalysis }) {
  const { input } = ctx
  const plotArea = ctx.plotArea
  const overlays = [
    ...input.heightCaps.map((c) => RESULTS.overlayCap(c.maxHeightM, c.partial)),
    ...input.frontages.filter((f) => f.band).map((f) => RESULTS.overlayBand(f.edge, f.band!.maxHeightM)),
  ]
  return (
    <section aria-label={RESULTS.rulesHeading}>
      <h2>{RESULTS.rulesHeading}</h2>
      <dl className="rules">
        <Row label={RESULTS.plotArea} value={UNITS.m2(plotArea)} />
        <Row label={RESULTS.maxFloorArea} value={UNITS.m2(plotArea * MAX_FAR)} />
        <Row label={RESULTS.openSpace} value={RESULTS.openSpaceValue(plotArea * MAX_FAR * MIN_OSR)} />
        <Row label={RESULTS.heightControl} value={`${RESULTS.heightControlValue}${ctx.control.note ? `. ${NOTE[ctx.control.note]}` : ''}`} />
        <Row label={RESULTS.useLimit} value={RESULTS.useLimitValue(ctx.limit.maxGfaM2, ctx.limit.viaRoadM)} />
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
  const name = DESIGN_NAMES[design.id]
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
            <Row label={RESULTS.metrics.far} value={UNITS.ratio(design.gfaM2 / plotArea)} />
            <Row label={RESULTS.metrics.height} value={UNITS.m(design.heightM)} />
            <Row label={RESULTS.metrics.floors} value={String(design.floors)} />
            <Row label={RESULTS.metrics.units(type)} value={units} />
            <Row label={RESULTS.metrics.parking} value={UNITS.spaces(design.parkingProvided)} />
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

export function ResultsPanel({ analysis, result, view, type, onView }: Props) {
  let body
  if (!analysis) {
    body = (
      <div className="empty">
        <h2>{RESULTS.emptyTitle}</h2>
        <p>{RESULTS.emptyBody}</p>
      </div>
    )
  } else if (!analysis.input.inZone) {
    body = <p className="notice">{RESULTS.outsideZone(analysis.zone)}</p>
  } else if (!result?.ctx) {
    body = <p className="notice">{RESULTS.noFrontage}</p>
  } else {
    const plotArea = result.ctx.plotArea
    const selected = view === 'envelope' ? null : result.designs.find((d) => d.id === view)
    body = (
      <>
        <RulesSummary ctx={result.ctx} analysis={analysis} />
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
