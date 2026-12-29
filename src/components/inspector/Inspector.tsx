import { ChevronLeft, ChevronRight, Layers, SlidersHorizontal, Sparkles } from 'lucide-react'
import { useAppStore, type InspectorTab } from '../../state/store'
import { useAiStore } from '../../features/ai/aiStore'
import { ControlsPanel } from './ControlsPanel'
import { LayersPanel } from './LayersPanel'
import { AIPanel } from './AIPanel'

const TABS: { id: InspectorTab; label: string; icon: React.ReactNode }[] = [
  { id: 'controls', label: 'Controls', icon: <SlidersHorizontal size={14} /> },
  { id: 'layers', label: 'Layers', icon: <Layers size={14} /> },
  { id: 'ai', label: 'AI', icon: <Sparkles size={14} /> },
]

export function Inspector() {
  const tab = useAppStore((s) => s.ui.inspectorTab)
  const collapsed = useAppStore((s) => s.ui.rightCollapsed)
  const setUI = useAppStore((s) => s.setUI)
  const layerCount = useAppStore((s) => s.project?.recipe.layers.length ?? 0)
  const aiTone = useAiStore((s) => {
    if (!s.bridgeReachable && s.bridgeError) return 'error'
    const st = s.status?.state
    if (st === 'connected') return 'ok'
    if (st === 'mock' || st === 'needs-password') return 'warn'
    return 'idle'
  })

  if (collapsed) {
    return (
      <aside className="panel-rail panel-rail-right" aria-label="Collapsed inspector">
        <button className="rail-toggle" onClick={() => setUI({ rightCollapsed: false })} title="Expand inspector" aria-label="Expand inspector">
          <ChevronLeft size={16} />
        </button>
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`rail-tab ${tab === t.id ? 'is-active' : ''}`}
            onClick={() => setUI({ rightCollapsed: false, inspectorTab: t.id })}
            title={t.label}
            aria-label={`Open ${t.label} inspector`}
          >
            {t.icon}
            {t.id === 'ai' ? <span className={`rail-dot tone-${aiTone}`} /> : null}
          </button>
        ))}
        <span className="rail-label">Inspector</span>
      </aside>
    )
  }

  return (
    <aside className="inspector" aria-label="Inspector" data-testid="inspector">
      <div className="inspector-tabs" role="tablist" aria-label="Inspector sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`inspector-tab ${tab === t.id ? 'is-active' : ''}`}
            onClick={() => setUI({ inspectorTab: t.id })}
            data-inspector-tab={t.id}
          >
            {t.icon}
            <span>{t.label}</span>
            {t.id === 'layers' ? <span className="tab-count">{layerCount}</span> : null}
            {t.id === 'ai' ? <span className={`tab-dot tone-${aiTone}`} /> : null}
          </button>
        ))}
        <button
          className="icon-btn icon-btn-sm inspector-collapse"
          onClick={() => setUI({ rightCollapsed: true })}
          title="Collapse inspector"
          aria-label="Collapse inspector"
        >
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="inspector-body">
        {tab === 'controls' ? <ControlsPanel /> : tab === 'layers' ? <LayersPanel /> : <AIPanel />}
      </div>
    </aside>
  )
}
