import { useState } from 'react'
import { DETAIL_LIMITS, ROAD_WIDTH_LIMIT } from '../app/limits'
import type { AppState } from '../app/urlState'
import { INPUTS, TYPE_NAMES } from '../constants/copy'
import type { FrontageOverride, PlotAnalysis } from '../data/plotSite'
import type { AreaInfo } from '../data/siteData'
import { BUILDING_TYPES } from '../rules/types'
import type { BuildingType, TypeDetails } from '../rules/types'

interface Props {
  areas: AreaInfo[]
  selectedArea: number
  state: AppState
  analysis: PlotAnalysis | null
  drawing: boolean
  onArea: (area: number) => void
  onType: (type: BuildingType) => void
  onDetails: (patch: Partial<TypeDetails>) => void
  onOverride: (edge: number, patch: Partial<FrontageOverride>) => void
  onHoverEdge: (edge: number | null) => void
  onDraw: () => void
  onClear: () => void
}

/** Number input that keeps what the user is typing and only reports values inside the range. */
function NumberField({ label, value, range, onChange }: {
  label: string; value: number; range: { min: number; max: number; step: number }; onChange: (v: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const parsed = Number(draft)
  const invalid = draft !== null && (draft.trim() === '' || !Number.isFinite(parsed) || parsed < range.min || parsed > range.max)
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number" inputMode="decimal" step={range.step} min={range.min} max={range.max}
        value={draft ?? String(value)} aria-invalid={invalid}
        onChange={(e) => {
          const raw = e.target.value
          setDraft(raw)
          const v = Number(raw)
          if (raw.trim() !== '' && Number.isFinite(v) && v >= range.min && v <= range.max) onChange(v)
        }}
        onBlur={() => setDraft(null)}
      />
      {invalid && <span className="field-error">{INPUTS.rangeError(range.min, range.max)}</span>}
    </label>
  )
}

export function InputsPanel({ areas, selectedArea, state, analysis, drawing, onArea, onType, onDetails, onOverride, onHoverEdge, onDraw, onClear }: Props) {
  const { type, details } = state
  const showEdges = analysis && !analysis.problem && analysis.input.inZone
  return (
    <aside className="panel panel-left" aria-label={INPUTS.panelLabel}>
      <label className="field">
        <span>{INPUTS.areaLabel}</span>
        <select value={selectedArea} onChange={(e) => onArea(Number(e.target.value))}>
          {areas.map((a) => (
            <option key={a.area} value={a.area}>{INPUTS.areaOption(a.area, a.label_station, a.area_ha)}</option>
          ))}
        </select>
      </label>

      <div className="button-row">
        <button type="button" className={`primary ${drawing ? 'drawing' : ''}`} aria-pressed={drawing} onClick={onDraw}>
          {drawing ? INPUTS.drawing : state.plot ? INPUTS.redrawPlot : INPUTS.drawPlot}
        </button>
        {state.plot && !drawing && <button type="button" onClick={onClear}>{INPUTS.clearPlot}</button>}
      </div>
      <p className="hint">{drawing ? INPUTS.drawingHint : INPUTS.drawHint}</p>

      <fieldset className="group">
        <legend>{INPUTS.typeLabel}</legend>
        <div className="segmented" role="radiogroup" aria-label={INPUTS.typeLabel}>
          {BUILDING_TYPES.map((t) => (
            <label key={t} className={t === type ? 'active' : ''}>
              <input type="radio" name="type" value={t} checked={t === type} onChange={() => onType(t)} />
              {TYPE_NAMES[t]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="group">
        <legend>{INPUTS.detailsHeading}</legend>
        {type !== 'office' && type !== 'retail' && (
          <NumberField label={INPUTS.unitSize(type)} value={details.unitSizeM2} range={DETAIL_LIMITS.unitSizeM2} onChange={(v) => onDetails({ unitSizeM2: v })} />
        )}
        <NumberField label={INPUTS.netToGross} value={details.netToGross} range={DETAIL_LIMITS.netToGross} onChange={(v) => onDetails({ netToGross: v })} />
        {type === 'hotel' && (
          <NumberField label={INPUTS.lobbyShare} value={details.lobbyShare} range={DETAIL_LIMITS.lobbyShare} onChange={(v) => onDetails({ lobbyShare: v })} />
        )}
        {type === 'retail' && (
          <label className="check" title={INPUTS.everydayGoodsHint}>
            <input type="checkbox" checked={details.everydayGoods} onChange={(e) => onDetails({ everydayGoods: e.target.checked })} />
            {INPUTS.everydayGoods}
          </label>
        )}
      </fieldset>

      {showEdges && (
        <fieldset className="group">
          <legend>{INPUTS.frontageHeading}</legend>
          <p className="hint">{INPUTS.frontageHint}</p>
          {analysis.edges.map((e) => {
            const f = analysis.input.frontages.find((fr) => fr.edge === e.index)
            return (
              <div
                key={e.index} className={`edge ${f ? 'edge-road' : ''}`}
                onMouseEnter={() => onHoverEdge(e.index)} onMouseLeave={() => onHoverEdge(null)}
                onFocus={() => onHoverEdge(e.index)} onBlur={() => onHoverEdge(null)}
              >
                <label className="check">
                  <input type="checkbox" checked={!!f} onChange={(ev) => onOverride(e.index, { enabled: ev.target.checked })} />
                  <strong>{INPUTS.edgeLabel(e.index, e.lengthM)}</strong>
                </label>
                <p className="hint">
                  {e.road
                    ? e.road.source === 'planned' ? INPUTS.roadFromPlanned(e.road.name, e.road.planned!) : INPUTS.roadFromClass(e.road.name, e.road.roadClass)
                    : INPUTS.noRoad}
                </p>
                {e.bandId && <p className="hint warn">{INPUTS.bandOnEdge}</p>}
                {f && (
                  <div className="edge-fields">
                    <NumberField label={INPUTS.roadWidth} value={f.widthM} range={ROAD_WIDTH_LIMIT} onChange={(v) => onOverride(e.index, { widthM: v, widthConfirmed: true })} />
                    <label className="check">
                      <input type="checkbox" checked={f.widthConfirmed} onChange={(ev) => onOverride(e.index, { widthConfirmed: ev.target.checked })} />
                      {INPUTS.widthConfirmed}
                    </label>
                    <label className="check" title={INPUTS.onwardHint}>
                      <input type="checkbox" checked={f.onwardConfirmed} onChange={(ev) => onOverride(e.index, { onwardConfirmed: ev.target.checked })} />
                      {INPUTS.onwardConfirmed}
                    </label>
                  </div>
                )}
              </div>
            )
          })}
        </fieldset>
      )}
    </aside>
  )
}
