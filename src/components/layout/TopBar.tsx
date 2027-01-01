import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  AudioLines,
  Camera,
  Check,
  Download,
  Gauge,
  HardDrive,
  Loader2,
  Maximize2,
  MonitorUp,
  Redo2,
  RotateCcw,
  Save,
  Settings,
  Undo2,
} from 'lucide-react'
import { useAppStore } from '../../state/store'
import { clockTime } from '../../utils/format'
import { Logo } from '../common/Logo'
import { useAudioStore } from '../../features/audio/audioStore'
import { openOutputWindow } from '../../features/output/outputWindow'

export function TopBar() {
  const project = useAppStore((s) => s.project)
  const projectName = project?.name ?? ''
  const projectId = project?.id
  const renameProject = useAppStore((s) => s.renameProject)
  const saveStatus = useAppStore((s) => s.saveStatus)
  const lastSavedAt = useAppStore((s) => s.lastSavedAt)
  const storageAvailable = useAppStore((s) => s.storageAvailable)
  const saveNow = useAppStore((s) => s.saveNow)
  const revertToCheckpoint = useAppStore((s) => s.revertToCheckpoint)
  const undo = useAppStore((s) => s.undo)
  const redo = useAppStore((s) => s.redo)
  const canUndo = useAppStore((s) => s.past.length > 0)
  const canRedo = useAppStore((s) => s.future.length > 0)
  const quality = useAppStore((s) => s.ui.quality)
  const snapshotCount = useAppStore((s) => s.project?.snapshots.length ?? 0)
  const audioReact = useAppStore((s) => s.ui.audioReact)
  const audioMode = useAudioStore((s) => s.mode)
  const audioInterrupted = useAudioStore((s) => s.interrupted)
  const audioLive = audioReact && audioMode !== null && !audioInterrupted
  const audioLost = audioMode !== null && audioInterrupted
  const setQuality = useAppStore((s) => s.setQuality)
  const openModal = useAppStore((s) => s.openModal)
  const setUI = useAppStore((s) => s.setUI)
  const pushToast = useAppStore((s) => s.pushToast)

  const handleOpenOutput = () => {
    if (!openOutputWindow()) {
      pushToast('Pop-up blocked — allow pop-ups for this page to open the output window.', 'warning')
    }
  }

  const [draftName, setDraftName] = useState(projectName)
  const focusedRef = useRef(false)
  useEffect(() => {
    if (!focusedRef.current) setDraftName(projectName)
  }, [projectName, projectId])

  const commitName = () => {
    const clean = draftName.trim()
    if (clean && clean !== projectName) renameProject(clean)
    else setDraftName(projectName)
  }

  let saveLabel: string
  let saveTone: 'ok' | 'busy' | 'warn' | 'error'
  let SaveIcon: typeof Check = Check
  if (!storageAvailable) {
    saveLabel = 'Storage unavailable'
    saveTone = 'warn'
    SaveIcon = HardDrive
  } else if (saveStatus === 'error') {
    saveLabel = 'Save failed — retry'
    saveTone = 'error'
    SaveIcon = AlertTriangle
  } else if (saveStatus === 'saving') {
    saveLabel = 'Saving…'
    saveTone = 'busy'
    SaveIcon = Loader2
  } else {
    saveLabel = lastSavedAt ? `Saved ${clockTime(lastSavedAt)}` : 'Saved'
    saveTone = 'ok'
    SaveIcon = Check
  }

  return (
    <header className="topbar" data-testid="topbar">
      <div className="topbar-left">
        <Logo />
        <span className="topbar-divider" />
        <div className="project-title-wrap">
          <input
            className="project-name-input"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onFocus={(e) => {
              focusedRef.current = true
              e.target.select()
            }}
            onBlur={() => {
              focusedRef.current = false
              commitName()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
              if (e.key === 'Escape') {
                setDraftName(projectName)
                ;(e.target as HTMLInputElement).blur()
              }
            }}
            aria-label="Project name"
            spellCheck={false}
            maxLength={80}
            data-testid="project-name"
          />
        </div>
        <button
          className={`save-pill tone-${saveTone}`}
          onClick={() => void saveNow()}
          title="Save now and commit a checkpoint for Revert (Ctrl+S)"
          data-testid="save-status"
        >
          <SaveIcon size={13} className={saveTone === 'busy' ? 'spin' : ''} />
          <span>{saveLabel}</span>
        </button>
        <button
          className="btn btn-sm btn-ghost revert-btn"
          onClick={revertToCheckpoint}
          title="Revert to the last saved checkpoint (press Save or Ctrl+S to update it)"
          data-testid="revert-btn"
        >
          <RotateCcw size={13} /> <span>Revert</span>
        </button>
      </div>

      <div className="topbar-right">
        <div className="undo-group">
          <button
            className="icon-btn"
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            data-testid="undo-btn"
          >
            <Undo2 size={16} />
          </button>
          <button
            className="icon-btn"
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
            data-testid="redo-btn"
          >
            <Redo2 size={16} />
          </button>
        </div>

        <label className="quality-select" title="Preview quality: changes render scale, bloom and particle counts">
          <Gauge size={14} />
          <span className="quality-label">Quality</span>
          <select
            value={quality}
            onChange={(e) => setQuality(e.target.value as 'low' | 'balanced' | 'high')}
            aria-label="Preview quality"
            data-testid="quality-select"
          >
            <option value="low">Low</option>
            <option value="balanced">Balanced</option>
            <option value="high">High</option>
          </select>
        </label>

        <button
          className={`btn btn-sm audio-trigger ${audioLive ? 'is-live' : ''}`}
          onClick={() => openModal('audio')}
          title={
            audioLive
              ? 'Music reactivity is live - open audio settings'
              : audioLost
                ? 'Music audio connection lost - open audio settings to reconnect'
                : 'Music reactivity: react to music played on the computer'
          }
          aria-label="Music reactivity"
          data-testid="audio-btn"
          data-live={audioLive ? 'true' : 'false'}
        >
          <AudioLines size={15} />
          <span className="audio-btn-label">Music</span>
          {audioLive ? <span className="audio-live-dot" /> : null}
        </button>
        <button
          className="icon-btn snapshot-open-btn"
          onClick={() => openModal('snapshots')}
          title="Snapshots & compare"
          aria-label={`Open snapshots & compare (${snapshotCount} saved)`}
          data-testid="open-snapshots-btn"
        >
          <Camera size={16} />
          {snapshotCount > 0 ? <span className="icon-badge">{snapshotCount}</span> : null}
        </button>

        <span className="topbar-divider" />

        <button className="btn btn-primary" onClick={() => openModal('export')} title="Export a still or loop" data-testid="export-btn">
          <Download size={15} /> Export
        </button>
        <button
          className="icon-btn"
          onClick={() => openModal('settings')}
          title="Settings, helpers & shortcuts"
          aria-label="Settings"
          data-testid="settings-btn"
        >
          <Settings size={17} />
        </button>
        <button
          className="icon-btn"
          onClick={handleOpenOutput}
          title="Open output window for a second screen"
          aria-label="Open output window for a second screen"
          data-testid="output-btn"
        >
          <MonitorUp size={17} />
        </button>
        <button
          className="icon-btn"
          onClick={() => setUI({ fullscreen: true })}
          title="Fullscreen preview (F)"
          aria-label="Enter fullscreen preview"
          data-testid="fullscreen-btn"
        >
          <Maximize2 size={16} />
        </button>
      </div>
    </header>
  )
}
