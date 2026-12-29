import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Eye,
  Maximize2,
  Pause,
  Play,
  RotateCw,
  Sparkles,
  X,
} from 'lucide-react'
import { useAppStore, selectSelectedLayer } from '../../state/store'
import { useAiStore } from '../../features/ai/aiStore'
import { getPreset } from '../../effects/registry'
import { formatTimeCode } from '../../utils/format'
import { StageCanvas } from './StageCanvas'

const ASPECT_RATIOS: Record<string, number | null> = {
  viewport: null,
  '16:9': 16 / 9,
  '1:1': 1,
  '9:16': 9 / 16,
}

function interactionHintFor(type: string | undefined): string {
  switch (type) {
    case 'particleField':
      return 'Move pointer to pull the particles · Click to send a pulse'
    case 'wavePattern':
      return 'Move pointer to bend the pattern · Click to ripple'
    case 'organicPattern':
      return 'Move pointer to excite the cells · Click to pulse'
    default:
      return 'Move pointer to bend the light · Click to send a pulse'
  }
}

export function Stage() {
  const innerRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })

  const hydration = useAppStore((s) => s.hydrated)
  const recipe = useAppStore((s) => s.project?.recipe ?? null)
  const aspectRatio = recipe?.canvas.aspectRatio ?? 'viewport'
  const fullscreen = useAppStore((s) => s.ui.fullscreen)
  const guides = useAppStore((s) => s.ui.guides)
  const compareRecipe = useAppStore((s) => s.ui.compareRecipe)
  const compareKind = useAppStore((s) => s.ui.compareKind)
  const compareLabel = useAppStore((s) => s.ui.compareLabel)
  const contextLost = useAppStore((s) => s.ui.contextLost)
  const interactionEnabled = useAppStore((s) => s.ui.interactionEnabled)
  const selectedLayer = useAppStore(selectSelectedLayer)
  const applyCompare = useAppStore((s) => s.applyCompare)
  const exitCompare = useAppStore((s) => s.exitCompare)
  const reloadRenderer = useAppStore((s) => s.reloadRenderer)
  const patchAnimation = useAppStore((s) => s.patchAnimation)
  const setPlayhead = useAppStore((s) => s.setPlayhead)
  const setFullscreen = useAppStore((s) => s.setUI)
  const draft = useAiStore((s) => s.draft)
  const applyDraft = useAiStore((s) => s.applyDraft)
  const discardDraft = useAiStore((s) => s.discardDraft)

  const [fsIdle, setFsIdle] = useState(false)
  const idleTimer = useRef<number | null>(null)

  useEffect(() => {
    const el = innerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect
      setBox({ w: r.width, h: r.height })
    })
    ro.observe(el)
    setBox({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (!fullscreen) {
      setFsIdle(false)
      if (idleTimer.current) window.clearTimeout(idleTimer.current)
      return
    }
    const wake = () => {
      setFsIdle(false)
      if (idleTimer.current) window.clearTimeout(idleTimer.current)
      idleTimer.current = window.setTimeout(() => setFsIdle(true), 2400)
    }
    wake()
    window.addEventListener('pointermove', wake)
    window.addEventListener('pointerdown', wake)
    window.addEventListener('keydown', wake)
    return () => {
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('keydown', wake)
      if (idleTimer.current) window.clearTimeout(idleTimer.current)
    }
  }, [fullscreen])

  if (!recipe) return <main className="stage" />

  const pad = fullscreen ? 0 : 22
  const availW = Math.max(1, box.w - pad * 2)
  const availH = Math.max(1, box.h - pad * 2)
  const ar = ASPECT_RATIOS[aspectRatio] ?? null
  let frameW = availW
  let frameH = availH
  if (ar) {
    if (availW / availH > ar) {
      frameH = availH
      frameW = availH * ar
    } else {
      frameW = availW
      frameH = availW / ar
    }
  }

  const preset = selectedLayer ? getPreset(selectedLayer.presetId) : null
  const showHint = !fullscreen && interactionEnabled && !compareRecipe && preset?.interactive
  const elapsed = recipe.animation.normalizedTime * recipe.animation.durationSeconds
  const playing = recipe.animation.playing
  const enabledLayers = recipe.layers.filter((l) => l.enabled).length

  return (
    <main
      className={`stage ${fullscreen ? 'is-fullscreen' : ''}`}
      data-testid="stage"
      onPointerMove={() => {
        /* activity also tracked at window level in fullscreen */
      }}
    >
      <div className="stage-inner" ref={innerRef}>
        <div
          className="canvas-frame"
          data-preview-frame
          style={{ width: Math.round(frameW), height: Math.round(frameH) }}
        >
          {hydration ? <StageCanvas /> : <div className="canvas-placeholder" />}

          {guides && !compareRecipe ? (
            <div className="guides" aria-hidden="true">
              <span className="guide v" style={{ left: '33.333%' }} />
              <span className="guide v" style={{ left: '66.666%' }} />
              <span className="guide h" style={{ top: '33.333%' }} />
              <span className="guide h" style={{ top: '66.666%' }} />
              <span className="guide center-h" />
              <span className="guide center-v" />
            </div>
          ) : null}

          {contextLost ? (
            <div className="stage-overlay context-lost" role="alert">
              <div className="context-lost-card">
                <AlertTriangle size={22} />
                <h3>Renderer paused — WebGL context lost</h3>
                <p>
                  The browser reclaimed the graphics context. Your project is safe and autosaved. Reload the renderer to
                  continue.
                </p>
                <button className="btn btn-primary" onClick={reloadRenderer}>
                  <RotateCw size={14} /> Reload renderer
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {!fullscreen && !compareRecipe && !draft ? (
          <>
            <div className="stage-chip stage-title-chip">
              <span className="stage-chip-kicker">Now showing</span>
              <span className="stage-chip-title">{recipe.title}</span>
              <span className="stage-chip-meta">
                {enabledLayers} of {recipe.layers.length} layer{recipe.layers.length === 1 ? '' : 's'} ·{' '}
                {recipe.canvas.aspectRatio === 'viewport' ? 'Viewport framing' : recipe.canvas.aspectRatio}
              </span>
            </div>
            <div className="stage-chip stage-badge-chip">
              <Eye size={13} />
              <span>Live preview</span>
            </div>
          </>
        ) : null}

        {compareRecipe && compareKind === 'manual' ? (
          <div className="stage-bar compare-bar" role="status">
            <span className="stage-bar-dot" />
            <span className="stage-bar-text">
              Comparing with <strong>{compareLabel ?? 'snapshot'}</strong>
            </span>
            <button className="btn btn-sm btn-primary" onClick={applyCompare}>
              Apply this version
            </button>
            <button className="btn btn-sm btn-ghost" onClick={exitCompare}>
              Exit compare
            </button>
          </div>
        ) : null}

        {draft ? (
          <div className="stage-bar compare-bar is-ai" role="status">
            <Sparkles size={14} />
            <span className="stage-bar-text">
              AI draft preview · <strong>{draft.title}</strong>
              {draft.simulated ? ' (simulated mock)' : ''}
            </span>
            <button className="btn btn-sm btn-primary" onClick={() => applyDraft()}>
              Apply {draft.kind === 'variations' ? `variation ${(draft.selectedVariation ?? 0) + 1}` : 'draft'}
            </button>
            <button className="btn btn-sm btn-ghost" onClick={discardDraft}>
              Discard
            </button>
          </div>
        ) : null}

        {showHint ? (
          <div className="interaction-hint" aria-hidden="true">
            <span className="hint-pulse" />
            {interactionHintFor(selectedLayer?.type)}
          </div>
        ) : null}

        {fullscreen ? (
          <>
            <button
              className={`fs-exit ${fsIdle ? 'is-idle' : ''}`}
              onClick={() => setFullscreen({ fullscreen: false })}
              aria-label="Exit fullscreen preview"
              title="Exit fullscreen (Esc)"
            >
              <X size={18} />
              <span>Exit preview</span>
            </button>
            <div className={`fs-transport ${fsIdle ? 'is-idle' : ''}`}>
              <button
                className="fs-play"
                onClick={() => patchAnimation({ playing: !playing }, { markDirty: false })}
                aria-label={playing ? 'Pause' : 'Play'}
              >
                {playing ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <input
                className="scrubber"
                type="range"
                min={0}
                max={1000}
                step={1}
                value={Math.round(recipe.animation.normalizedTime * 1000)}
                onChange={(e) => setPlayhead(Number(e.target.value) / 1000)}
                aria-label="Scrub animation time"
                style={{ ['--fill' as string]: `${recipe.animation.normalizedTime * 100}%` }}
              />
              <span className="fs-time">
                {formatTimeCode(elapsed)} / {formatTimeCode(recipe.animation.durationSeconds)}
              </span>
              <button
                className="fs-btn"
                onClick={() => setFullscreen({ fullscreen: false })}
                aria-label="Exit fullscreen"
              >
                <Maximize2 size={15} />
              </button>
            </div>
          </>
        ) : null}
      </div>
    </main>
  )
}
