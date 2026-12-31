import { useEffect } from 'react'
import { useAppStore } from '../state/store'
import { useAiStore } from '../features/ai/aiStore'
import { ensurePresetThumbnails } from '../features/presets/thumbnails'
import { TopBar } from '../components/layout/TopBar'
import { LeftPanel } from '../components/layout/LeftPanel'
import { Inspector } from '../components/inspector/Inspector'
import { Stage } from '../components/stage/Stage'
import { Transport } from '../components/timeline/Transport'
import { Toasts } from '../components/common/Toasts'
import { Logo } from '../components/common/Logo'
import { ExportDialog } from '../components/dialogs/ExportDialog'
import { VariationsDialog } from '../components/dialogs/VariationsDialog'
import { SnapshotsDialog } from '../components/dialogs/SnapshotsDialog'
import { SettingsDialog } from '../components/dialogs/SettingsDialog'
import { AudioDialog } from '../components/dialogs/AudioDialog'
import { useOutputSync } from '../features/output/useOutputSync'

function Splash() {
  return (
    <div className="splash" data-testid="splash">
      <div className="splash-glow" />
      <Logo />
      <p>Preparing the studio…</p>
    </div>
  )
}

export function App() {
  const hydrated = useAppStore((s) => s.hydrated)
  const init = useAppStore((s) => s.init)
  const modal = useAppStore((s) => s.ui.modal)
  const fullscreen = useAppStore((s) => s.ui.fullscreen)
  const leftCollapsed = useAppStore((s) => s.ui.leftCollapsed)
  const rightCollapsed = useAppStore((s) => s.ui.rightCollapsed)

  useOutputSync()

  useEffect(() => {
    void init()
  }, [init])

  useEffect(() => {
    if (!hydrated) return
    void useAiStore.getState().checkStatus()
    void ensurePresetThumbnails()
  }, [hydrated])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useAppStore.getState()
      const target = e.target as HTMLElement | null
      const typing =
        !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      const onControl = !!target && (typing || !!target.closest('button, a, [role="button"]'))
      const mod = e.ctrlKey || e.metaKey

      if (e.key === 'Escape') {
        if (st.ui.modal) return // dialogs handle their own Escape
        if (st.ui.fullscreen) {
          st.setUI({ fullscreen: false })
          return
        }
        if (st.ui.compareRecipe) {
          if (st.ui.compareKind === 'ai') useAiStore.getState().discardDraft()
          else st.exitCompare()
        }
        return
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void st.saveNow()
        return
      }
      if (mod && e.key.toLowerCase() === 'z') {
        if (typing) return
        e.preventDefault()
        if (e.shiftKey) st.redo()
        else st.undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        if (typing) return
        e.preventDefault()
        st.redo()
        return
      }
      if (onControl || st.ui.modal) return
      const key = e.key.toLowerCase()
      if (e.key === ' ') {
        e.preventDefault()
        const anim = st.project?.recipe.animation
        if (anim) st.patchAnimation({ playing: !anim.playing }, { markDirty: false })
      } else if (key === 'f') {
        e.preventDefault()
        if (e.shiftKey) st.toggleGuides()
        else st.setUI({ fullscreen: !st.ui.fullscreen })
      } else if (key === 'g') {
        st.toggleGuides()
      } else if (key === 'r') {
        st.randomize()
      } else if (key === 'v') {
        st.openVariations()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        const st = useAppStore.getState()
        if (st.project && st.saveStatus === 'saving') void st.saveNow()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  if (!hydrated) return <Splash />

  return (
    <div
      className={`app ${fullscreen ? 'is-fullscreen' : ''}`}
      data-testid="app"
      data-left-collapsed={leftCollapsed ? 'true' : 'false'}
      data-right-collapsed={rightCollapsed ? 'true' : 'false'}
    >
      <TopBar />
      <div className="workspace">
        <LeftPanel />
        <Stage />
        <Inspector />
      </div>
      <Transport />
      <Toasts />
      {modal === 'export' ? <ExportDialog /> : null}
      {modal === 'variations' ? <VariationsDialog /> : null}
      {modal === 'snapshots' ? <SnapshotsDialog /> : null}
      {modal === 'settings' ? <SettingsDialog /> : null}
      {modal === 'audio' ? <AudioDialog /> : null}
    </div>
  )
}
