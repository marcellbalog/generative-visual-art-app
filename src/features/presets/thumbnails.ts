import { useEffect, useState } from 'react'
import { createRecipeFromPreset } from '../../effects/factory'
import { PRESETS } from '../../effects/registry'
import { renderThumbnail } from '../../graphics/export/offscreen'

// Preset library thumbnails are rendered once per browser session with the real
// WebGL engine and cached in memory + sessionStorage so the library stays instant.
// Legacy key retained so cached thumbnails and session state survive the rename.
const CACHE_KEY = 'lumaforge.presetThumbs.v3'
const cache = new Map<string, string>()
const listeners = new Set<() => void>()
let started = false
let loadedFromStorage = false

function emit() {
  for (const l of listeners) l()
}

function loadFromStorage() {
  if (loadedFromStorage) return
  loadedFromStorage = true
  try {
    const raw = sessionStorage.getItem(CACHE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Record<string, string>
    for (const p of PRESETS) {
      const v = parsed[p.id]
      if (typeof v === 'string' && v.startsWith('data:image/')) cache.set(p.id, v)
    }
  } catch {
    // sessionStorage unavailable — thumbnails will simply be regenerated.
  }
}

function persist() {
  try {
    const obj: Record<string, string> = {}
    for (const p of PRESETS) {
      const v = cache.get(p.id)
      if (v) obj[p.id] = v
    }
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(obj))
  } catch {
    // ignore quota errors
  }
}

export function getPresetThumbnail(presetId: string): string | undefined {
  return cache.get(presetId)
}

export async function ensurePresetThumbnails() {
  loadFromStorage()
  emit()
  if (started) return
  started = true
  const missing = PRESETS.filter((p) => !cache.has(p.id))
  if (missing.length === 0) return
  for (const preset of missing) {
    await new Promise((r) => setTimeout(r, 16))
    try {
      const recipe = createRecipeFromPreset(preset.id, { normalizedTime: 0.36, playing: false })
      const thumb = renderThumbnail(recipe, 336, 210, 0.36, 'balanced')
      cache.set(preset.id, thumb)
      emit()
    } catch (err) {
      console.warn(`Could not render thumbnail for ${preset.id}:`, err)
      started = false
      return
    }
  }
  persist()
}

export function usePresetThumbnail(presetId: string): string | undefined {
  const [thumb, setThumb] = useState<string | undefined>(() => cache.get(presetId))
  useEffect(() => {
    const update = () => setThumb(cache.get(presetId))
    listeners.add(update)
    void ensurePresetThumbnails()
    update()
    return () => {
      listeners.delete(update)
    }
  }, [presetId])
  return thumb
}

/** Re-render a preset thumbnail (used after renderer recovery). */
export function clearPresetThumbnailCache() {
  cache.clear()
  started = false
  try {
    sessionStorage.removeItem(CACHE_KEY)
  } catch {
    // ignore
  }
  emit()
}
