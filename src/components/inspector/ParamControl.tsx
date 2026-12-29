import { useEffect, useState } from 'react'
import { Lock, LockOpen, Plus, RotateCcw, X } from 'lucide-react'
import type { EffectLayer, ParamDescriptor, ParamValue } from '../../types'
import { useAppStore } from '../../state/store'
import { normalizeHexColor } from '../../effects/palettes'
import { formatNumber } from '../../utils/format'

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex)
  if (!m) return [128, 128, 128]
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a)
  const [r2, g2, b2] = hexToRgb(b)
  const to = (v: number) => Math.round(v).toString(16).padStart(2, '0')
  return `#${to(r1 + (r2 - r1) * t)}${to(g1 + (g2 - g1) * t)}${to(b1 + (b2 - b1) * t)}`.toUpperCase()
}

function sameValue(a: ParamValue | undefined, b: ParamValue | undefined): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-6
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => x === b[i])
  return a === b
}

interface NumberProps {
  desc: ParamDescriptor
  value: number
  onCommit: (n: number) => void
  showLabel?: boolean
}

export function NumberField({ desc, value, onCommit, showLabel = true }: NumberProps) {
  const step = desc.step ?? 0.01
  const min = desc.min ?? 0
  const max = desc.max ?? 100
  const [text, setText] = useState(() => formatNumber(value, step))
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!focused) setText(formatNumber(value, step))
  }, [value, focused, step])

  const pct = Math.max(0, Math.min(100, ((value - min) / Math.max(1e-9, max - min)) * 100))

  const commitText = () => {
    const n = Number(text)
    if (Number.isFinite(n)) {
      const clamped = Math.min(max, Math.max(min, n))
      onCommit(clamped)
      setText(formatNumber(clamped, step))
    } else {
      setText(formatNumber(value, step))
    }
  }

  return (
    <>
      <div className="param-top">
        {showLabel ? (
          <label className="param-label" title={desc.description} htmlFor={`param-${desc.key}-num`}>
            <span className="param-label-text">{desc.label}</span>
            {desc.description ? <span className="help-dot" aria-hidden="true">?</span> : null}
          </label>
        ) : (
          <span />
        )}
        <div className="param-value-group">
          <input
            id={`param-${desc.key}-num`}
            className="num-input"
            type="text"
            inputMode="decimal"
            value={text}
            data-param-input={desc.key}
            aria-label={`${desc.label} numeric value`}
            onFocus={(e) => {
              setFocused(true)
              e.target.select()
            }}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => {
              setFocused(false)
              commitText()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                ;(e.target as HTMLInputElement).blur()
              } else if (e.key === 'Escape') {
                setText(formatNumber(value, step))
                ;(e.target as HTMLInputElement).blur()
              } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                const dir = e.key === 'ArrowUp' ? 1 : -1
                const next = Math.min(max, Math.max(min, value + dir * step))
                onCommit(next)
              }
            }}
          />
          {desc.unit ? <span className="param-unit">{desc.unit}</span> : null}
        </div>
      </div>
      <input
        className="slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        data-param-slider={desc.key}
        aria-label={desc.label}
        style={{ ['--fill' as string]: `${pct}%` }}
        onChange={(e) => onCommit(Number(e.target.value))}
      />
    </>
  )
}

interface PaletteProps {
  desc: ParamDescriptor
  stops: string[]
  onCommit: (stops: string[]) => void
}

function PaletteStopsField({ desc, stops, onCommit }: PaletteProps) {
  const clean = stops.map((s) => normalizeHexColor(s))
  const addStop = () => {
    if (clean.length >= 5) return
    const last = clean[clean.length - 1]
    const prev = clean[clean.length - 2] ?? last
    onCommit([...clean, mixHex(prev, last, 0.5)])
  }
  return (
    <>
      <div className="palette-bar" style={{ background: `linear-gradient(90deg, ${clean.join(', ')})` }} aria-hidden="true" />
      <div className="palette-stops">
        {clean.map((c, i) => (
          <div className="palette-stop" key={`${i}-${c}`}>
            <label className="swatch" style={{ background: c }} title={`Stop ${i + 1}: ${c}`}>
              <input
                type="color"
                value={c}
                aria-label={`${desc.label} stop ${i + 1}`}
                data-palette-stop={i}
                onChange={(e) => {
                  const next = [...clean]
                  next[i] = e.target.value.toUpperCase()
                  onCommit(next)
                }}
              />
            </label>
            {clean.length > 2 ? (
              <button
                type="button"
                className="stop-remove"
                onClick={() => onCommit(clean.filter((_, j) => j !== i))}
                title="Remove stop"
                aria-label={`Remove colour stop ${i + 1}`}
              >
                <X size={9} />
              </button>
            ) : null}
          </div>
        ))}
        {clean.length < 5 ? (
          <button type="button" className="stop-add" onClick={addStop} title="Add colour stop (max 5)" aria-label="Add colour stop">
            <Plus size={13} />
          </button>
        ) : null}
      </div>
    </>
  )
}

interface ParamControlProps {
  layer: EffectLayer
  desc: ParamDescriptor
}

export function ParamControl({ layer, desc }: ParamControlProps) {
  const setParam = useAppStore((s) => s.setParam)
  const resetParam = useAppStore((s) => s.resetParam)
  const toggleLock = useAppStore((s) => s.toggleLock)
  const value = layer.params[desc.key]
  const locked = layer.lockedParams.includes(desc.key)
  const isDefault = sameValue(value, desc.defaultValue)

  const commit = (v: ParamValue) => setParam(layer.id, desc.key, v)

  let body: React.ReactNode
  switch (desc.type) {
    case 'number':
      body = (
        <NumberField
          desc={desc}
          value={typeof value === 'number' ? value : Number(desc.defaultValue) || 0}
          onCommit={(n) => commit(n)}
        />
      )
      break
    case 'select': {
      const current = String(value ?? desc.defaultValue)
      const options = desc.options ?? []
      const hasCurrent = options.some((o) => o.value === current)
      body = (
        <div className="param-top">
          <label className="param-label" title={desc.description}>
            <span className="param-label-text">{desc.label}</span>
            {desc.description ? <span className="help-dot" aria-hidden="true">?</span> : null}
          </label>
          <select
            className="select-input param-select"
            value={current}
            data-param-select={desc.key}
            aria-label={desc.label}
            onChange={(e) => commit(e.target.value)}
          >
            {!hasCurrent ? <option value={current}>{current}</option> : null}
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      )
      break
    }
    case 'boolean': {
      const on = value === true
      body = (
        <div className="param-top param-top-toggle">
          <span className="param-label" title={desc.description}>
            <span className="param-label-text">{desc.label}</span>
            {desc.description ? <span className="help-dot" aria-hidden="true">?</span> : null}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={desc.label}
            className={`switch ${on ? 'is-on' : ''}`}
            onClick={() => commit(!on)}
          >
            <span className="switch-thumb" />
          </button>
        </div>
      )
      break
    }
    case 'palette': {
      const stops = Array.isArray(value) ? value.map(String) : Array.isArray(desc.defaultValue) ? (desc.defaultValue as string[]) : []
      body = (
        <>
          <div className="param-top">
            <span className="param-label" title={desc.description}>
              <span className="param-label-text">{desc.label}</span>
              {desc.description ? <span className="help-dot" aria-hidden="true">?</span> : null}
            </span>
            <span className="param-hint">{stops.length} stops</span>
          </div>
          <PaletteStopsField desc={desc} stops={stops} onCommit={(next) => commit(next)} />
        </>
      )
      break
    }
    case 'color': {
      const hex = normalizeHexColor(String(value ?? desc.defaultValue ?? '#000000'))
      body = (
        <div className="param-top">
          <label className="param-label" title={desc.description}>
            <span className="param-label-text">{desc.label}</span>
            {desc.description ? <span className="help-dot" aria-hidden="true">?</span> : null}
          </label>
          <div className="color-field">
            <label className="swatch swatch-sm" style={{ background: hex }}>
              <input type="color" value={hex} aria-label={desc.label} onChange={(e) => commit(e.target.value.toUpperCase())} />
            </label>
            <HexInput hex={hex} onCommit={(v) => commit(v)} label={desc.label} />
          </div>
        </div>
      )
      break
    }
    default:
      body = null
  }

  return (
    <div className="param-row" data-param={desc.key}>
      <div className="param-main">{body}</div>
      <div className="param-actions">
        <button
          type="button"
          className={`mini-btn lock-btn ${locked ? 'is-locked' : ''}`}
          onClick={() => toggleLock(layer.id, desc.key)}
          aria-pressed={locked}
          aria-label={`${locked ? 'Unlock' : 'Lock'} ${desc.label} for variations`}
          title={locked ? 'Locked — Randomize and Variations keep this value' : 'Lock so Randomize and Variations keep this value'}
          data-lock={desc.key}
        >
          {locked ? <Lock size={12} /> : <LockOpen size={12} />}
        </button>
        <button
          type="button"
          className="mini-btn"
          onClick={() => resetParam(layer.id, desc.key)}
          disabled={isDefault}
          aria-label={`Reset ${desc.label} to default`}
          title="Reset to preset default"
          data-reset={desc.key}
        >
          <RotateCcw size={12} />
        </button>
      </div>
    </div>
  )
}

export function HexInput({ hex, onCommit, label }: { hex: string; onCommit: (hex: string) => void; label: string }) {
  const [text, setText] = useState(hex)
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) setText(hex)
  }, [hex, focused])
  return (
    <input
      className="num-input hex-input"
      value={text}
      aria-label={`${label} hex value`}
      spellCheck={false}
      onFocus={(e) => {
        setFocused(true)
        e.target.select()
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        setFocused(false)
        const m = /^#?([0-9a-fA-F]{6})$/.exec(text.trim())
        if (m) onCommit(`#${m[1].toUpperCase()}`)
        else setText(hex)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
    />
  )
}

export { PaletteStopsField }
