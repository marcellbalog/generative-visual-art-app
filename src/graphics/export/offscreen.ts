import type { AudioReactionStyle, EffectRecipe, PreviewQuality } from '../../types'
import type { AudioFrame } from '../../features/audio/audioBus'
import { ArtRenderer } from '../renderer/ArtRenderer'

let shared: ArtRenderer | null = null

/**
 * A single shared offscreen renderer used for preset thumbnails, variation
 * previews, snapshot thumbnails, PNG export and WebM frame capture.
 * Reusing one WebGL context avoids exhausting the browser's context limit.
 */
function getSharedRenderer(): ArtRenderer {
  if (!shared) {
    const canvas = document.createElement('canvas')
    shared = new ArtRenderer(canvas, { offscreen: true })
  }
  return shared
}

export function disposeSharedRenderer() {
  if (shared) {
    shared.dispose()
    shared.forceContextLoss()
    shared = null
  }
}

/** Render a small JPEG data-URL preview of a recipe at a given loop phase. */
export function renderThumbnail(
  recipe: EffectRecipe,
  width: number,
  height: number,
  phase = 0.35,
  quality: PreviewQuality = 'balanced',
): string {
  const r = getSharedRenderer()
  r.renderStill(recipe, phase, { width, height, quality })
  return r.canvas.toDataURL('image/jpeg', 0.86)
}

/**
 * Render a full-quality PNG still of a recipe at an exact pixel size.
 * Pass `audio` to freeze the current music-reactivity state into the still
 * (omitted for deterministic thumbnails/snapshots).
 */
export async function renderStillPng(
  recipe: EffectRecipe,
  width: number,
  height: number,
  phase: number,
  audio?: AudioFrame | null,
  audioStyle?: AudioReactionStyle,
): Promise<Blob> {
  const r = getSharedRenderer()
  r.renderStill(recipe, phase, { width, height, quality: 'high', audio: audio ?? null, audioStyle })
  return await new Promise<Blob>((resolve, reject) => {
    try {
      r.canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('The browser could not encode the PNG image.'))
      }, 'image/png')
    } catch (err) {
      reject(err instanceof Error ? err : new Error('PNG encoding failed.'))
    }
  })
}

export function pickWebmMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c
  }
  return null
}

export interface RecordOptions {
  recipe: EffectRecipe
  width: number
  height: number
  durationSeconds?: number
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
}

/**
 * Record one full animation loop to WebM in real time using a dedicated
 * offscreen canvas + MediaRecorder. Throws a descriptive error if the browser
 * cannot record canvas streams.
 */
export async function recordLoopWebm(opts: RecordOptions): Promise<Blob> {
  const mimeType = pickWebmMimeType()
  if (!mimeType) {
    throw new Error('This browser does not support WebM recording via MediaRecorder. PNG still export remains available.')
  }
  const { recipe, width, height } = opts
  const duration = Math.max(1, opts.durationSeconds ?? recipe.animation.durationSeconds)
  const canvas = document.createElement('canvas')
  const renderer = new ArtRenderer(canvas, { offscreen: true })
  try {
    // Compile layers with the first frame at the exact size.
    renderer.renderStill(recipe, 0, { width, height, quality: 'high' })
    const stream = canvas.captureStream(30)
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 })
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data)
    }
    const stopped = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve()
      recorder.onerror = () => reject(new Error('The browser recorder failed while encoding WebM.'))
    })
    recorder.start(120)
    const start = performance.now()
    await new Promise<void>((resolve, reject) => {
      const tick = () => {
        if (opts.signal?.aborted) {
          reject(new Error('Recording cancelled.'))
          return
        }
        const elapsed = (performance.now() - start) / 1000
        const frac = Math.min(0.9999, elapsed / duration)
        renderer.renderAtPhase(frac)
        opts.onProgress?.(frac)
        if (elapsed >= duration) {
          resolve()
          return
        }
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    recorder.stop()
    stream.getTracks().forEach((t) => t.stop())
    await stopped
    if (chunks.length === 0) throw new Error('No video data was produced by the recorder.')
    return new Blob(chunks, { type: mimeType })
  } finally {
    renderer.dispose()
    renderer.forceContextLoss()
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
