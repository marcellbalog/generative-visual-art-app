import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Download, FileImage, Film, Loader2, Square, X } from 'lucide-react'
import { Modal } from '../common/Modal'
import { useAppStore } from '../../state/store'
import { downloadBlob, pickWebmMimeType, recordLoopWebm, renderStillPng } from '../../graphics/export/offscreen'
import { getActiveAudioSnapshot } from '../../features/audio/audioBus'
import { slugify } from '../../utils/id'
import { formatBytes, formatTimeCode } from '../../utils/format'

type AspectChoice = 'current' | '16:9' | '1:1' | '9:16'

const ASPECT_OPTIONS: { value: AspectChoice; label: string; hint: string }[] = [
  { value: 'current', label: 'Current', hint: 'Matches the studio preview framing' },
  { value: '16:9', label: '16:9', hint: 'Landscape · 1600 × 900' },
  { value: '1:1', label: '1:1', hint: 'Square · 1440 × 1440' },
  { value: '9:16', label: '9:16', hint: 'Portrait · 900 × 1600' },
]

const MAX_EXPORT_DIM = 4096
const BASE_LONG_SIDE = 1440
const RECORD_LONG_SIDE = 1280

function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2)
}

function dimensionsFor(choice: AspectChoice, previewAspect: number, scale: number, longSide: number): { width: number; height: number } {
  let a: number
  if (choice === '16:9') a = 16 / 9
  else if (choice === '1:1') a = 1
  else if (choice === '9:16') a = 9 / 16
  else a = previewAspect
  if (a >= 1) return { width: even(longSide * scale), height: even((longSide * scale) / a) }
  return { width: even(longSide * scale * a), height: even(longSide * scale) }
}

function measurePreviewAspect(): number {
  const el = document.querySelector('[data-preview-frame]') as HTMLElement | null
  if (el) {
    const r = el.getBoundingClientRect()
    if (r.width > 8 && r.height > 8) return r.width / r.height
  }
  return 16 / 9
}

export function ExportDialog() {
  const recipe = useAppStore((s) => s.project?.recipe ?? null)
  const closeModal = useAppStore((s) => s.closeModal)
  const pushToast = useAppStore((s) => s.pushToast)

  const [previewAspect] = useState(() => measurePreviewAspect())
  const [aspect, setAspect] = useState<AspectChoice>(() => {
    const a = recipe?.canvas.aspectRatio
    return a === '16:9' || a === '1:1' || a === '9:16' ? a : 'current'
  })
  const [scale, setScale] = useState<1 | 2>(1)
  const [busy, setBusy] = useState<'png' | 'webm' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recordProgress, setRecordProgress] = useState(0)
  const [lastExport, setLastExport] = useState<{ kind: 'png' | 'webm'; name: string; size: number } | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const webmMime = useMemo(() => pickWebmMimeType(), [])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  if (!recipe) return null

  const dim1 = dimensionsFor(aspect, previewAspect, 1, BASE_LONG_SIDE)
  const dim2 = dimensionsFor(aspect, previewAspect, 2, BASE_LONG_SIDE)
  const twoXSafe = Math.max(dim2.width, dim2.height) <= MAX_EXPORT_DIM
  const dims = scale === 2 && twoXSafe ? dim2 : dim1
  const exceeded = Math.max(dim2.width, dim2.height) > MAX_EXPORT_DIM
  const recordDims = dimensionsFor(aspect, previewAspect, 1, RECORD_LONG_SIDE)
  const effectiveScale = scale === 2 && twoXSafe ? 2 : 1

  const close = () => {
    if (busy === 'webm') abortRef.current?.abort()
    if (!busy) closeModal()
  }

  const handlePng = async () => {
    if (busy) return
    setBusy('png')
    setError(null)
    try {
      await new Promise((r) => setTimeout(r, 40))
      // If music reactivity is live, freeze the current audio state into the PNG so the
      // exported still matches the reactive frame on screen.
      const ui = useAppStore.getState().ui
      const audio = getActiveAudioSnapshot(ui.audioReact, ui.audioIntensity)
      const blob = await renderStillPng(recipe, dims.width, dims.height, recipe.animation.normalizedTime, audio)
      const name = `${slugify(recipe.title || 'lumadisplay')}-${dims.width}x${dims.height}.png`
      downloadBlob(blob, name)
      setLastExport({ kind: 'png', name, size: blob.size })
      pushToast(`Exported PNG · ${dims.width} × ${dims.height}`, 'success')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(`PNG export failed: ${msg}`)
      pushToast(`PNG export failed: ${msg}`, 'error')
    } finally {
      setBusy(null)
    }
  }

  const handleWebm = async () => {
    if (busy) return
    if (!webmMime) {
      setError('This browser does not support WebM recording via MediaRecorder. PNG still export remains available.')
      return
    }
    setBusy('webm')
    setError(null)
    setRecordProgress(0)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const blob = await recordLoopWebm({
        recipe,
        width: recordDims.width,
        height: recordDims.height,
        durationSeconds: recipe.animation.durationSeconds,
        onProgress: (p) => setRecordProgress(p),
        signal: controller.signal,
      })
      const name = `${slugify(recipe.title || 'lumadisplay')}-loop-${recordDims.width}x${recordDims.height}.webm`
      downloadBlob(blob, name)
      setLastExport({ kind: 'webm', name, size: blob.size })
      pushToast(`Recorded WebM loop · ${formatTimeCode(recipe.animation.durationSeconds)}`, 'success')
      setRecordProgress(1)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(controller.signal.aborted ? 'Recording cancelled.' : `WebM recording failed: ${msg}`)
    } finally {
      abortRef.current = null
      setBusy(null)
    }
  }

  const cancelRecording = () => {
    abortRef.current?.abort()
  }

  return (
    <Modal
      title="Export artwork"
      subtitle="Clean renders at exact target dimensions — no interface, guides, handles or overlays."
      icon={<Download size={17} />}
      size="lg"
      onClose={close}
      testId="export-modal"
    >
      <div className="export-grid">
        <section className="export-section">
          <h3 className="export-heading">
            <FileImage size={15} /> Still image · PNG
          </h3>

          <label className="field-label">Aspect ratio</label>
          <div className="aspect-options" role="radiogroup" aria-label="Export aspect ratio">
            {ASPECT_OPTIONS.map((o) => (
              <button
                key={o.value}
                role="radio"
                aria-checked={aspect === o.value}
                className={`aspect-option ${aspect === o.value ? 'is-active' : ''}`}
                onClick={() => setAspect(o.value)}
                title={o.hint}
                data-export-aspect={o.value}
              >
                <span
                  className="aspect-glyph"
                  style={{
                    width: o.value === '9:16' ? 11 : o.value === '1:1' ? 18 : 26,
                    height: o.value === '9:16' ? 22 : o.value === '1:1' ? 18 : 15,
                  }}
                />
                <span className="aspect-label">{o.label}</span>
              </button>
            ))}
          </div>

          <label className="field-label">Resolution</label>
          <div className="scale-options" role="radiogroup" aria-label="Export resolution">
            <button
              role="radio"
              aria-checked={effectiveScale === 1}
              className={`scale-option ${effectiveScale === 1 ? 'is-active' : ''}`}
              onClick={() => setScale(1)}
              data-export-scale="1"
            >
              <strong>1×</strong>
              <span>
                {dim1.width} × {dim1.height}
              </span>
            </button>
            <button
              role="radio"
              aria-checked={effectiveScale === 2}
              className={`scale-option ${effectiveScale === 2 ? 'is-active' : ''}`}
              onClick={() => setScale(2)}
              disabled={!twoXSafe}
              data-export-scale="2"
              title={twoXSafe ? 'Double resolution render' : '2× exceeds the safe 4096 px GPU limit'}
            >
              <strong>2×</strong>
              <span>
                {dim2.width} × {dim2.height}
              </span>
            </button>
          </div>
          {exceeded ? (
            <p className="field-hint warn-text">
              2× exceeds the safe {MAX_EXPORT_DIM} px WebGL render limit for this aspect ratio, so it is disabled. Use 1× or
              a narrower aspect.
            </p>
          ) : (
            <p className="field-hint">
              Renders exactly {dims.width} × {dims.height} px from the WebGL pipeline at full quality, independent of the
              preview quality setting. Uses the current playhead time ({formatTimeCode(recipe.animation.normalizedTime * recipe.animation.durationSeconds)});
              if music reactivity is active, the current audio state is frozen into the still.
            </p>
          )}

          {error && busy !== 'webm' ? (
            <div className="inline-alert inline-alert-error" role="alert" data-testid="export-error">
              <AlertCircle size={14} /> <span>{error}</span>
            </div>
          ) : null}

          <button className="btn btn-primary export-primary" onClick={() => void handlePng()} disabled={busy !== null} data-testid="export-png-btn">
            {busy === 'png' ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
            {busy === 'png' ? 'Rendering full-quality frame…' : `Export PNG · ${dims.width} × ${dims.height}`}
          </button>

          {lastExport?.kind === 'png' ? (
            <div className="export-result" role="status" data-testid="export-success">
              <CheckCircle2 size={14} /> <span>Downloaded {lastExport.name} ({formatBytes(lastExport.size)})</span>
            </div>
          ) : null}
        </section>

        <section className="export-section export-loop">
          <h3 className="export-heading">
            <Film size={15} /> Animated loop · WebM <span className="experimental-tag">experimental</span>
          </h3>
          <p className="field-hint">
            Records one full loop ({formatTimeCode(recipe.animation.durationSeconds)}) in real time at{' '}
            {recordDims.width} × {recordDims.height} using the browser's MediaRecorder. Keep this tab visible while it
            records. The clip is a clean render with no interface.
          </p>
          {!webmMime ? (
            <div className="inline-alert inline-alert-warning" data-testid="webm-unsupported">
              <AlertCircle size={14} />
              <span>This browser does not support WebM canvas recording (MediaRecorder). PNG still export works normally.</span>
            </div>
          ) : null}
          {busy === 'webm' ? (
            <div className="record-progress" data-testid="record-progress">
              <div className="progress-row">
                <span>
                  <Square size={11} /> Recording loop… {Math.round(recordProgress * 100)}%
                </span>
                <button className="btn btn-sm btn-secondary" onClick={cancelRecording}>
                  <X size={12} /> Cancel
                </button>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${Math.round(recordProgress * 100)}%` }} />
              </div>
            </div>
          ) : (
            <button className="btn btn-secondary" onClick={() => void handleWebm()} disabled={busy !== null || !webmMime} data-testid="export-webm-btn">
              <Film size={14} /> Record {Math.round(recipe.animation.durationSeconds)}s loop · {recordDims.width} × {recordDims.height}
            </button>
          )}
          {error && busy !== 'png' && busy !== 'webm' ? (
            <div className="inline-alert inline-alert-warning">
              <AlertCircle size={14} /> <span>{error}</span>
            </div>
          ) : null}
          {lastExport?.kind === 'webm' ? (
            <div className="export-result" role="status">
              <CheckCircle2 size={14} /> <span>Downloaded {lastExport.name} ({formatBytes(lastExport.size)})</span>
            </div>
          ) : null}
          <p className="field-hint muted">
            WebM export is video-only and captures the loop in real time; timing may vary slightly depending on frame
            rate. For pixel-exact results use PNG stills at any playhead position.
          </p>
        </section>
      </div>
    </Modal>
  )
}
