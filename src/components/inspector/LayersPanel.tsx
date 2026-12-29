import { useEffect, useRef, useState, type ComponentType } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Dna,
  Eye,
  EyeOff,
  Hexagon,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Waves,
} from 'lucide-react'
import { BLEND_MODES, BLEND_MODE_LABELS, MAX_LAYERS, type BlendMode, type EffectType } from '../../types'
import { useAppStore, selectSelectedLayer } from '../../state/store'
import { EFFECT_FAMILIES, PRESETS, getPreset } from '../../effects/registry'

const TYPE_ICONS: Record<EffectType, ComponentType<{ size?: number }>> = {
  proceduralField: Waves,
  particleField: Sparkles,
  wavePattern: Hexagon,
  organicPattern: Dna,
}

function AddLayerMenu({ onClose }: { onClose: () => void }) {
  const addLayerFromPreset = useAppStore((s) => s.addLayerFromPreset)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <div className="add-layer-menu" ref={ref} role="menu" aria-label="Add layer">
      <div className="add-layer-title">Add a layer on top</div>
      {EFFECT_FAMILIES.map((family) => {
        const presets = PRESETS.filter((p) => p.type === family.type)
        const Icon = TYPE_ICONS[family.type]
        return (
          <div className="add-layer-group" key={family.type}>
            <div className="add-layer-group-title">
              <Icon size={12} /> {family.label}
            </div>
            {presets.map((p) => (
              <button
                key={p.id}
                className="add-layer-item"
                role="menuitem"
                data-add-preset={p.id}
                onClick={() => {
                  addLayerFromPreset(p.id)
                  onClose()
                }}
              >
                <span className="add-layer-item-name">{p.name}</span>
                <span className="add-layer-item-meta">{p.category}</span>
              </button>
            ))}
          </div>
        )
      })}
    </div>
  )
}

export function LayersPanel() {
  const layers = useAppStore((s) => s.project?.recipe.layers ?? [])
  const selectedLayer = useAppStore(selectSelectedLayer)
  const selectedId = selectedLayer?.id ?? null
  const toggleLayerEnabled = useAppStore((s) => s.toggleLayerEnabled)
  const setLayerBlend = useAppStore((s) => s.setLayerBlend)
  const setLayerOpacity = useAppStore((s) => s.setLayerOpacity)
  const reorderLayer = useAppStore((s) => s.reorderLayer)
  const duplicateLayer = useAppStore((s) => s.duplicateLayer)
  const removeLayer = useAppStore((s) => s.removeLayer)
  const selectLayer = useAppStore((s) => s.selectLayer)
  const renameLayer = useAppStore((s) => s.renameLayer)
  const setUI = useAppStore((s) => s.setUI)

  const [menuOpen, setMenuOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')

  const ordered = [...layers].reverse()

  return (
    <div className="layers-panel" data-testid="layers-panel">
      <div className="layers-top">
        <div>
          <div className="layers-title">Composition stack</div>
          <div className="layers-sub">
            {layers.length} of {MAX_LAYERS} layers · top renders last
          </div>
        </div>
        <div className="add-layer-wrap">
          <button
            className="btn btn-sm btn-secondary"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            data-testid="add-layer-btn"
          >
            <Plus size={13} /> Add layer
          </button>
          {menuOpen ? <AddLayerMenu onClose={() => setMenuOpen(false)} /> : null}
        </div>
      </div>

      <div className="layer-list">
        {ordered.map((layer) => {
          const idx = layers.findIndex((l) => l.id === layer.id)
          const selected = layer.id === selectedId
          const isTop = idx === layers.length - 1
          const isBottom = idx === 0
          const preset = getPreset(layer.presetId)
          const Icon = TYPE_ICONS[layer.type]
          const editing = editingId === layer.id
          return (
            <div
              key={layer.id}
              className={`layer-card ${selected ? 'is-selected' : ''} ${layer.enabled ? '' : 'is-off'}`}
              onClick={() => selectLayer(layer.id)}
              data-layer-id={layer.id}
              data-layer-preset={layer.presetId}
            >
              <div className="layer-row">
                <button
                  className="icon-btn icon-btn-sm layer-eye"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleLayerEnabled(layer.id)
                  }}
                  title={layer.enabled ? 'Disable layer' : 'Enable layer'}
                  aria-label={layer.enabled ? `Disable ${layer.name}` : `Enable ${layer.name}`}
                  aria-pressed={layer.enabled}
                  data-layer-toggle
                >
                  {layer.enabled ? <Eye size={14} /> : <EyeOff size={14} />}
                </button>
                <span className={`layer-type-icon type-${layer.type}`}>
                  <Icon size={14} />
                </span>
                <div className="layer-names">
                  {editing ? (
                    <input
                      className="layer-name-input"
                      value={editName}
                      autoFocus
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={() => {
                        renameLayer(layer.id, editName)
                        setEditingId(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                        if (e.key === 'Escape') setEditingId(null)
                      }}
                      aria-label="Layer name"
                    />
                  ) : (
                    <span
                      className="layer-name"
                      title="Double-click to rename"
                      onDoubleClick={(e) => {
                        e.stopPropagation()
                        setEditingId(layer.id)
                        setEditName(layer.name)
                      }}
                    >
                      {layer.name}
                    </span>
                  )}
                  <span className="layer-sub">
                    {preset?.name ?? layer.presetId} · {BLEND_MODE_LABELS[layer.blendMode]} {Math.round(layer.opacity * 100)}%
                  </span>
                </div>
                <div className="layer-tools" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="icon-btn icon-btn-xs"
                    disabled={isTop}
                    onClick={() => reorderLayer(layer.id, 'up')}
                    title="Move up (composite later / on top)"
                    aria-label={`Move ${layer.name} up`}
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    className="icon-btn icon-btn-xs"
                    disabled={isBottom}
                    onClick={() => reorderLayer(layer.id, 'down')}
                    title="Move down (composite earlier / below)"
                    aria-label={`Move ${layer.name} down`}
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    className="icon-btn icon-btn-xs"
                    onClick={() => duplicateLayer(layer.id)}
                    title="Duplicate layer"
                    aria-label={`Duplicate ${layer.name}`}
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    className="icon-btn icon-btn-xs danger-hover"
                    onClick={() => removeLayer(layer.id)}
                    title="Remove layer"
                    aria-label={`Remove ${layer.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {selected ? (
                <div className="layer-detail" onClick={(e) => e.stopPropagation()}>
                  <div className="layer-detail-row">
                    <label htmlFor={`layer-opacity-${layer.id}`}>Opacity</label>
                    <input
                      id={`layer-opacity-${layer.id}`}
                      className="slider slider-compact"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(layer.opacity * 100)}
                      style={{ ['--fill' as string]: `${Math.round(layer.opacity * 100)}%` }}
                      onChange={(e) => setLayerOpacity(layer.id, Number(e.target.value) / 100)}
                      data-layer-opacity
                    />
                    <span className="mono layer-opacity-val">{Math.round(layer.opacity * 100)}%</span>
                  </div>
                  <div className="layer-detail-row">
                    <label htmlFor={`layer-blend-${layer.id}`}>Blend</label>
                    <select
                      id={`layer-blend-${layer.id}`}
                      className="select-input"
                      value={layer.blendMode}
                      onChange={(e) => setLayerBlend(layer.id, e.target.value as BlendMode)}
                      data-layer-blend
                    >
                      {BLEND_MODES.map((m) => (
                        <option key={m} value={m}>
                          {BLEND_MODE_LABELS[m]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="layer-detail-row layer-detail-actions">
                    <span className="layer-lock-note">
                      {layer.lockedParams.length > 0
                        ? `${layer.lockedParams.length} locked control${layer.lockedParams.length === 1 ? '' : 's'}`
                        : 'No locked controls'}
                    </span>
                    <button
                      className="text-btn accent"
                      onClick={() => setUI({ inspectorTab: 'controls' })}
                      data-edit-layer-controls
                    >
                      Edit controls →
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      <div className="layers-footer">
        <Layers size={13} />
        <p>
          Layers composite from bottom to top. A Screen or Add overlay lets lower layers glow through; Normal at 100%
          replaces what is beneath it. Blend modes work for every combination of layers.
        </p>
      </div>
    </div>
  )
}
