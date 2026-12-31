import { Compass, Crosshair, Gauge, Hand, Keyboard, RotateCcw, Settings2 } from 'lucide-react'
import { Modal } from '../common/Modal'
import { useAppStore } from '../../state/store'
import { resetActiveInteraction } from '../../graphics/renderer/bridge'
import type { PreviewQuality } from '../../types'

const QUALITY_OPTIONS: { id: PreviewQuality; label: string; title: string }[] = [
  {
    id: 'low',
    label: 'Low',
    title: 'Reduced render scale, bloom off and fewer particles — for integrated graphics or large displays.',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    title: 'Full-resolution shaders, restrained bloom and a 420-particle budget — recommended for most desktops.',
  },
  {
    id: 'high',
    label: 'High',
    title: 'Up to 2× device pixel ratio (capped at 2560 px), a 640-particle budget and finer trails.',
  },
]

const SHORTCUTS: [string, string][] = [
  ['Space', 'Play / pause animation'],
  ['F', 'Enter fullscreen preview'],
  ['Esc', 'Exit fullscreen, close dialog, or leave compare'],
  ['Shift + F', 'Toggle safe guides'],
  ['R', 'Randomize unlocked controls'],
  ['V', 'Open Variations'],
  ['Ctrl / ⌘ + Z', 'Undo'],
  ['Ctrl / ⌘ + Shift + Z', 'Redo'],
  ['Ctrl / ⌘ + S', 'Save now & set Revert checkpoint'],
]

export function SettingsDialog() {
  const closeModal = useAppStore((s) => s.closeModal)
  const quality = useAppStore((s) => s.ui.quality)
  const setQuality = useAppStore((s) => s.setQuality)
  const interactionEnabled = useAppStore((s) => s.ui.interactionEnabled)
  const setInteractionEnabled = useAppStore((s) => s.setInteractionEnabled)
  const guides = useAppStore((s) => s.ui.guides)
  const toggleGuides = useAppStore((s) => s.toggleGuides)
  const pushToast = useAppStore((s) => s.pushToast)

  return (
    <Modal
      title="Settings"
      subtitle="Preview quality, canvas helpers and keyboard shortcuts — stored in this browser."
      icon={<Settings2 size={17} />}
      size="md"
      onClose={closeModal}
      testId="settings-modal"
    >
      <section className="settings-section">
        <h3 className="settings-heading">
          <Gauge size={15} /> Preview quality
        </h3>
        <div className="quality-seg" role="radiogroup" aria-label="Preview quality">
          {QUALITY_OPTIONS.map((q) => (
            <button
              key={q.id}
              role="radio"
              aria-checked={quality === q.id}
              className={`quality-seg-btn ${quality === q.id ? 'is-active' : ''}`}
              onClick={() => setQuality(q.id)}
              title={q.title}
              data-quality-option={q.id}
            >
              {q.label}
            </button>
          ))}
        </div>
        <p className="field-hint">Live preview only — PNG exports always render at full quality.</p>
      </section>

      <section className="settings-section">
        <h3 className="settings-heading">
          <Hand size={15} /> Canvas interaction &amp; helpers
        </h3>
        <div className="settings-toggle-row">
          <div>
            <div className="settings-row-title">Pointer affects the artwork</div>
            <div className="settings-row-detail">Move the pointer to bend light, pull particles or swell cells; click to send a pulse.</div>
          </div>
          <button
            role="switch"
            aria-checked={interactionEnabled}
            aria-label="Pointer affects the artwork"
            className={`switch ${interactionEnabled ? 'is-on' : ''}`}
            onClick={() => setInteractionEnabled(!interactionEnabled)}
            data-testid="interaction-toggle"
          >
            <span className="switch-thumb" />
          </button>
        </div>
        <div className="settings-inline">
          <button
            className="btn btn-sm btn-secondary"
            onClick={() => {
              resetActiveInteraction()
              pushToast('Pointer influence recentred', 'info')
            }}
            data-testid="reset-interaction-btn"
          >
            <RotateCcw size={13} /> Recentre &amp; reset interaction
          </button>
        </div>
        <div className="settings-toggle-row">
          <div>
            <div className="settings-row-title">
              <Crosshair size={13} /> Safe guides
            </div>
            <div className="settings-row-detail">Rule-of-thirds and centre guides. Never included in exports.</div>
          </div>
          <button
            role="switch"
            aria-checked={guides}
            aria-label="Show safe guides"
            className={`switch ${guides ? 'is-on' : ''}`}
            onClick={toggleGuides}
            data-testid="guides-toggle"
          >
            <span className="switch-thumb" />
          </button>
        </div>
      </section>

      <section className="settings-section">
        <h3 className="settings-heading">
          <Keyboard size={15} /> Keyboard shortcuts
        </h3>
        <div className="shortcut-grid">
          {SHORTCUTS.map(([key, desc]) => (
            <div className="shortcut-row" key={key}>
              <kbd>{key}</kbd>
              <span>{desc}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="settings-section settings-about">
        <h3 className="settings-heading">
          <Compass size={15} /> About lumadisplay
        </h3>
        <p className="field-hint">
          lumadisplay v1.0 — a local-first generative art studio. Your artwork and project files never leave this machine.
        </p>
      </section>
    </Modal>
  )
}
