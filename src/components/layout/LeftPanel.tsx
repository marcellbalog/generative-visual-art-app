import { ChevronLeft, ChevronRight, FolderOpen, LayoutGrid } from 'lucide-react'
import { useAppStore, type LeftTab } from '../../state/store'
import { PresetLibrary } from '../library/PresetLibrary'
import { ProjectList } from '../library/ProjectList'

const LEFT_TABS: { id: LeftTab; label: string; icon: React.ReactNode }[] = [
  { id: 'presets', label: 'Presets', icon: <LayoutGrid size={14} /> },
  { id: 'projects', label: 'Projects', icon: <FolderOpen size={14} /> },
]

export function LeftPanel() {
  const collapsed = useAppStore((s) => s.ui.leftCollapsed)
  const tab = useAppStore((s) => s.ui.leftTab)
  const projectCount = useAppStore((s) => s.projects.length)
  const setUI = useAppStore((s) => s.setUI)

  if (collapsed) {
    return (
      <aside className="panel-rail panel-rail-left" aria-label="Collapsed library">
        <button className="rail-toggle" onClick={() => setUI({ leftCollapsed: false })} title="Expand library" aria-label="Expand library">
          <ChevronRight size={16} />
        </button>
        {LEFT_TABS.map((t) => (
          <button
            key={t.id}
            className={`rail-tab ${tab === t.id ? 'is-active' : ''}`}
            onClick={() => setUI({ leftCollapsed: false, leftTab: t.id })}
            title={t.label}
            aria-label={`Open ${t.label}`}
          >
            {t.icon}
          </button>
        ))}
        <span className="rail-label">Library</span>
      </aside>
    )
  }

  return (
    <aside className="left-panel" aria-label="Preset library and projects" data-testid="left-panel">
      <div className="left-tabs" role="tablist" aria-label="Library sections">
        {LEFT_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`left-tab ${tab === t.id ? 'is-active' : ''}`}
            onClick={() => setUI({ leftTab: t.id })}
            data-left-tab={t.id}
          >
            {t.icon}
            <span>{t.label}</span>
            {t.id === 'projects' ? <span className="tab-count">{projectCount}</span> : null}
          </button>
        ))}
        <button
          className="icon-btn icon-btn-sm left-collapse"
          onClick={() => setUI({ leftCollapsed: true })}
          title="Collapse library"
          aria-label="Collapse library"
        >
          <ChevronLeft size={15} />
        </button>
      </div>
      <div className="left-body">{tab === 'presets' ? <PresetLibrary /> : <ProjectList />}</div>
    </aside>
  )
}
