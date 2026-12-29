import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Dices, Lock, LockOpen, RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { ParamDescriptor } from '../../types'
import { useAppStore, selectSelectedLayer } from '../../state/store'
import { requirePreset, EFFECT_FAMILIES } from '../../effects/registry'
import { RENDER_CONTROLS } from '../../effects/renderControls'
import { normalizeHexColor } from '../../effects/palettes'
import { formatNumber } from '../../utils/format'
import { NumberField, ParamControl, HexInput } from './ParamControl'

function groupDescriptors(params: ParamDescriptor[]): [string, ParamDescriptor[]][] {
  const map = new Map<string, ParamDescriptor[]>()
  for (const d of params) {
    const g = d.group ?? 'Parameters'
    if (!map.has(g)) map.set(g, [])
    map.get(g)!.push(d)
  }
  return Array.from(map.entries())
}

function SeedInput({ value, onCommit, label }: { value: number; onCommit: (n: number) => void; label: string }) {
  const [text, setText] = useState(String(value))
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) setText(String(value))
  }, [value, focused])
  const commit = () => {
    const n = Number(text)
    if (Number.isFinite(n)) {
      const clamped = Math.max(0, Math.min(999999, Math.round(n)))
      onCommit(clamped)
      setText(String(clamped))
    } else setText(String(value))
  }
  return (
    <input
      className="num-input seed-input"
      type="text"
      inputMode="numeric"
      value={text}
      aria-label={label}
      data-seed-input
      onFocus={(e) => {
        setFocused(true)
        e.target.select()
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        setFocused(false)
        commit()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') {
          setText(String(value))
          ;(e.target as HTMLInputElement).blur()
        }
      }}
    />
  )
}

function CompositionSection() {
  const render = useAppStore((s) => s.project?.recipe.render)
  const setRenderSetting = useAppStore((s) => s.setRenderSetting)
  const resetRender = useAppStore((s) => s.resetRender)
  const [open, setOpen] = useState(true)
  if (!render) return null

  return (
    <section className={`section ${open ? '' : 'is-collapsed'}`} data-testid="composition-section">
      <div className="section-head">
        <button className="section-toggle" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className="section-title">Composition</span>
          <span className="section-tag">Global</span>
        </button>
        <button className="text-btn" onClick={resetRender} title="Reset all composition and output controls">
          Reset
        </button>
      </div>
      {open ? (
        <div className="section-body">
          <p className="section-note">Output, light and framing applied to the whole stack.</p>
          {RENDER_CONTROLS.filter((c) => c.key !== 'backgroundColor').map((c) => {
            const value = render[c.key as keyof typeof render] as number
            const desc: ParamDescriptor = {
              key: c.key,
              label: c.label,
              description: c.description,
              type: 'number',
              min: c.min,
              max: c.max,
              step: c.step,
              defaultValue: c.defaultValue as number,
              unit: c.unit,
            }
            const isDefault = Math.abs(value - (c.defaultValue as number)) < 1e-6
            return (
              <div className="param-row" key={c.key} data-render-param={c.key}>
                <div className="param-main">
                  <NumberField desc={desc} value={value} onCommit={(n) => setRenderSetting(c.key, n)} />
                </div>
                <div className="param-actions single">
                  <button
                    type="button"
                    className="mini-btn"
                    disabled={isDefault}
                    onClick={() => setRenderSetting(c.key, c.defaultValue as number)}
                    title="Reset to default"
                    aria-label={`Reset ${c.label}`}
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
              </div>
            )
          })}
          <div className="param-row" data-render-param="backgroundColor">
            <div className="param-main">
              <div className="param-top">
                <span className="param-label" title="Deep background colour behind transparent layers">
                  <span className="param-label-text">Backdrop colour</span>
                </span>
                <div className="color-field">
                  <label className="swatch swatch-sm" style={{ background: normalizeHexColor(render.backgroundColor) }}>
                    <input
                      type="color"
                      value={normalizeHexColor(render.backgroundColor)}
                      aria-label="Backdrop colour picker"
                      onChange={(e) => setRenderSetting('backgroundColor', e.target.value.toUpperCase())}
                    />
                  </label>
                  <HexInput
                    hex={normalizeHexColor(render.backgroundColor)}
                    label="Backdrop colour"
                    onCommit={(hex) => setRenderSetting('backgroundColor', hex)}
                  />
                </div>
              </div>
            </div>
            <div className="param-actions single">
              <button
                type="button"
                className="mini-btn"
                disabled={normalizeHexColor(render.backgroundColor) === '#05060D'}
                onClick={() => setRenderSetting('backgroundColor', '#05060D')}
                title="Reset backdrop colour"
                aria-label="Reset backdrop colour"
              >
                <RotateCcw size={12} />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}

export function ControlsPanel() {
  const layer = useAppStore(selectSelectedLayer)
  const setSeed = useAppStore((s) => s.setSeed)
  const randomizeSeed = useAppStore((s) => s.randomizeSeed)
  const toggleLock = useAppStore((s) => s.toggleLock)
  const resetLayer = useAppStore((s) => s.resetLayer)
  const resetAll = useAppStore((s) => s.resetAll)

  if (!layer) {
    return (
      <div className="empty-panel">
        <SlidersHorizontal size={20} />
        <p>No layer selected.</p>
      </div>
    )
  }

  const preset = requirePreset(layer.presetId)
  const family = EFFECT_FAMILIES.find((f) => f.type === layer.type)
  const groups = groupDescriptors(preset.params)
  const seedLocked = layer.lockedParams.includes('seed')
  const lockedCount = layer.lockedParams.length

  return (
    <div className="controls-panel" data-testid="controls-panel">
      <CompositionSection />

      <section className="section layer-section">
        <div className="layer-editor-head">
          <div className="layer-editor-titles">
            <span className="eyebrow">
              {family?.shortLabel ?? 'Layer'} · {preset.system}
            </span>
            <h3 className="layer-editor-name" title={layer.name}>
              {layer.name}
            </h3>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => resetLayer(layer.id)}
            title="Reset this layer's seed and parameters to preset defaults"
          >
            <RotateCcw size={12} /> Reset layer
          </button>
        </div>

        <div className="param-row seed-row">
          <div className="param-main">
            <div className="param-top">
              <label className="param-label" title="Deterministic random seed. The same seed always reproduces this layer's procedural structure.">
                <span className="param-label-text">Layer seed</span>
                <span className="help-dot" aria-hidden="true">?</span>
              </label>
              <div className="seed-input-wrap">
                <SeedInput value={layer.seed} label="Layer seed" onCommit={(n) => setSeed(layer.id, n)} />
              </div>
            </div>
          </div>
          <div className="param-actions">
            <button
              type="button"
              className="mini-btn lock-btn"
              onClick={() => randomizeSeed(layer.id)}
              title="Generate a new seed"
              aria-label="Generate a new seed"
              data-randomize-seed
            >
              <Dices size={13} />
            </button>
            <button
              type="button"
              className={`mini-btn lock-btn ${seedLocked ? 'is-locked' : ''}`}
              onClick={() => toggleLock(layer.id, 'seed')}
              aria-pressed={seedLocked}
              title={seedLocked ? 'Seed locked — variations keep it' : 'Lock seed for variations'}
              aria-label="Lock seed for variations"
              data-lock="seed"
            >
              {seedLocked ? <Lock size={12} /> : <LockOpen size={12} />}
            </button>
            <button
              type="button"
              className="mini-btn"
              onClick={() => setSeed(layer.id, preset.defaultSeed)}
              disabled={layer.seed === preset.defaultSeed}
              title="Reset seed to preset default"
              aria-label="Reset seed to default"
            >
              <RotateCcw size={12} />
            </button>
          </div>
        </div>

        {groups.map(([group, descs]) => (
          <div className="param-group" key={group}>
            <div className="param-group-title">
              <span>{group}</span>
              <span className="param-group-line" />
            </div>
            {descs.map((desc) => (
              <ParamControl key={desc.key} layer={layer} desc={desc} />
            ))}
          </div>
        ))}

        <div className="controls-footer">
          <span className="lock-summary">
            {lockedCount > 0 ? `${lockedCount} control${lockedCount === 1 ? '' : 's'} locked` : 'Nothing locked — Randomize varies every control'}
          </span>
          <button className="text-btn" onClick={resetAll} title="Reset composition output and this layer to defaults">
            Reset all
          </button>
        </div>
      </section>
    </div>
  )
}

export { formatNumber }
