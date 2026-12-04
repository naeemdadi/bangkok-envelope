import type { AppState } from '../app/urlState'
import { INPUTS, TYPE_NAMES } from '../constants/copy'
import type { FrontageOverride, PlotAnalysis } from '../data/plotSite'
import type { AreaInfo } from '../data/siteData'
import { BUILDING_TYPES } from '../rules/types'
import type { BuildingType, TypeDetails } from '../rules/types'

interface Props {
  areas: AreaInfo[]
  state: AppState
  analysis: PlotAnalysis | null
  onArea: (area: number) => void
  onType: (type: BuildingType) => void
  onDetails: (patch: Partial<TypeDetails>) => void
  onOverride: (edge: number, patch: Partial<FrontageOverride>) => void
  onDraw: () => void
  onClear: () => void
}

function NumberField({ label, value, step, min, max, onChange }: {
  label: string; value: number; step: number; min: number; max: number; onChange: (v: number) => void
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number" value={value} step={step} min={min} max={max}
        onChange={(e) => {
          const v = Number(e.target.value)
          if (Number.isFinite(v) && v >= min && v <= max) onChange(v)
        }}
      />
    </label>
  )
}

export function InputsPanel({ areas, state, analysis, onArea, onType, onDetails, onOverride, onDraw, onClear }: Props) {
  const { type, details } = state
  return (
    <aside className="panel panel-left" aria-label={INPUTS.panelLabel}>
      <label className="field">
        <span>{INPUTS.areaLabel}</span>
        <select value={state.area} onChange={(e) => onArea(Number(e.target.value))}>
          {areas.map((a) => (
            <option key={a.area} value={a.area}>{INPUTS.areaOption(a.area, a.label_station, a.area_ha)}</option>
          ))}
        </select>
      </label>

      <div className="button-row">
        <button type="button" className="primary" onClick={onDraw}>{state.plot ? INPUTS.redrawPlot : INPUTS.drawPlot}</button>
        {state.plot && <button type="button" onClick={onClear}>{INPUTS.clearPlot}</button>}
      </div>
      <p className="hint">{INPUTS.drawHint}</p>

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
          <NumberField label={INPUTS.unitSize(type)} value={details.unitSizeM2} step={1} min={15} max={500} onChange={(v) => onDetails({ unitSizeM2: v })} />
        )}
        <NumberField label={INPUTS.netToGross} value={details.netToGross} step={0.01} min={0.4} max={0.95} onChange={(v) => onDetails({ netToGross: v })} />
        {type === 'hotel' && (
          <NumberField label={INPUTS.lobbyShare} value={details.lobbyShare} step={0.01} min={0} max={0.3} onChange={(v) => onDetails({ lobbyShare: v })} />
        )}
        {type === 'retail' && (
          <label className="check" title={INPUTS.everydayGoodsHint}>
            <input type="checkbox" checked={details.everydayGoods} onChange={(e) => onDetails({ everydayGoods: e.target.checked })} />
            {INPUTS.everydayGoods}
          </label>
        )}
      </fieldset>

      {analysis && (
        <fieldset className="group">
          <legend>{INPUTS.frontageHeading}</legend>
          <p className="hint">{INPUTS.frontageHint}</p>
          {analysis.edges.map((e) => {
            const f = analysis.input.frontages.find((fr) => fr.edge === e.index)
            return (
              <div key={e.index} className={`edge ${f ? 'edge-road' : ''}`}>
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
                    <NumberField label={INPUTS.roadWidth} value={f.widthM} step={0.5} min={2} max={100} onChange={(v) => onOverride(e.index, { widthM: v, widthConfirmed: true })} />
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
