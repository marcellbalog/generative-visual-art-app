import { create } from 'zustand'
import {
  DEFAULT_ANIMATION,
  DEFAULT_RENDER_SETTINGS,
  MAX_LAYERS,
  SCHEMA_VERSION,
  type AnimationSettings,
  type ArtProject,
  type ArtSnapshot,
  type AudioReactionStyle,
  type BlendMode,
  type EffectLayer,
  type EffectRecipe,
  type ParamValue,
  type PreviewQuality,
  type RenderSettings,
} from '../types'
import { createId } from '../utils/id'
import { clamp, Rng, roundToStep } from '../utils/rng'
import {
  createLayerFromPreset,
  createRecipeFromPreset,
  createStarterProject,
} from '../effects/factory'
import {
  CURATED_PALETTES,
  getPaletteColors,
  matchPaletteId,
  normalizeHexColor,
} from '../effects/palettes'
import { DEFAULT_PRESET_ID, getParamDescriptor, getPreset, requirePreset } from '../effects/registry'
import { RENDER_CONTROLS, RENDER_RANGES } from '../effects/renderControls'
import {
  ValidationError,
  parseProjectFile,
  sanitizeRecipe,
} from '../schemas/recipe'
import { projectRepo } from '../storage/db'
import {
  generateLocalVariations,
  randomizeRecipe,
} from '../features/variations/engine'
import { renderThumbnail } from '../graphics/export/offscreen'
import { DEFAULT_AUDIO_STYLE, isAudioReactionStyle } from '../features/audio/reaction'

export type InspectorTab = 'controls' | 'layers' | 'ai'
export type LeftTab = 'presets' | 'projects'
export type ModalKind = null | 'export' | 'variations' | 'snapshots' | 'settings' | 'audio' | 'confirm-delete-project'
export type ToastKind = 'info' | 'success' | 'error' | 'warning'

export interface Toast {
  id: string
  kind: ToastKind
  message: string
}

export interface VariationItem {
  id: string
  label: string
  hint: string
  recipe: EffectRecipe
  thumbnail?: string
}

interface UIPrefs {
  quality: PreviewQuality
  interactionEnabled: boolean
  guides: boolean
  favorites: string[]
  audioReact: boolean
  audioIntensity: number
  audioStyle: AudioReactionStyle
}

// Legacy key retained so existing local UI preferences survive the rename.
const PREFS_KEY = 'lumaforge.prefs.v1'

function loadPrefs(): UIPrefs {
  const defaults: UIPrefs = {
    quality: 'balanced',
    interactionEnabled: true,
    guides: false,
    favorites: [],
    audioReact: false,
    audioIntensity: 1,
    audioStyle: DEFAULT_AUDIO_STYLE,
  }
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as Partial<UIPrefs>
    const quality: PreviewQuality =
      parsed.quality === 'low' || parsed.quality === 'balanced' || parsed.quality === 'high' ? parsed.quality : 'balanced'
    return {
      quality,
      interactionEnabled: typeof parsed.interactionEnabled === 'boolean' ? parsed.interactionEnabled : true,
      guides: parsed.guides === true,
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites.filter((f): f is string => typeof f === 'string') : [],
      audioReact: parsed.audioReact === true,
      audioIntensity:
        typeof parsed.audioIntensity === 'number' && Number.isFinite(parsed.audioIntensity)
          ? clamp(parsed.audioIntensity, 0.2, 2)
          : 1,
      audioStyle: isAudioReactionStyle(parsed.audioStyle) ? parsed.audioStyle : DEFAULT_AUDIO_STYLE,
    }
  } catch {
    return defaults
  }
}

function savePrefs(prefs: UIPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Preferences are non-critical.
  }
}

function byUpdatedDesc(a: ArtProject, b: ArtProject) {
  return a.updatedAt > b.updatedAt ? -1 : a.updatedAt < b.updatedAt ? 1 : 0
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return String(err)
}

export interface AppState {
  hydrated: boolean
  storageAvailable: boolean
  project: ArtProject | null
  projects: ArtProject[]
  past: EffectRecipe[]
  future: EffectRecipe[]
  lastCoalesce: { key: string; time: number } | null
  checkpoint: EffectRecipe | null
  saveStatus: 'idle' | 'saving' | 'saved' | 'error'
  lastSavedAt: string | null
  seekToken: number
  docVersion: number
  ui: {
    leftTab: LeftTab
    inspectorTab: InspectorTab
    leftCollapsed: boolean
    rightCollapsed: boolean
    fullscreen: boolean
    quality: PreviewQuality
    interactionEnabled: boolean
    guides: boolean
    audioReact: boolean
    audioIntensity: number
    audioStyle: AudioReactionStyle
    selectedLayerId: string | null
    modal: ModalKind
    compareRecipe: EffectRecipe | null
    compareLabel: string | null
    compareKind: 'manual' | 'ai' | null
    presetSearch: string
    presetCategory: string
    favorites: string[]
    contextLost: boolean
    rendererKey: number
    hoverHelp: string | null
  }
  variations: { loading: boolean; items: VariationItem[]; error: string | null; token: number }
  toasts: Toast[]

  // lifecycle
  init: () => Promise<void>
  pushToast: (message: string, kind?: ToastKind) => void
  dismissToast: (id: string) => void

  // projects
  newProject: (presetId?: string) => Promise<void>
  openProject: (id: string) => Promise<void>
  renameProject: (name: string) => void
  duplicateProject: (id: string) => Promise<void>
  deleteProject: (id: string) => Promise<void>
  importProject: (text: string) => Promise<{ ok: boolean; error?: string }>
  saveNow: () => Promise<void>
  revertToCheckpoint: () => void

  // recipe editing
  setParam: (layerId: string, key: string, value: ParamValue) => void
  resetParam: (layerId: string, key: string) => void
  resetLayer: (layerId: string) => void
  resetRender: () => void
  resetAll: () => void
  randomizeSeed: (layerId: string) => void
  setSeed: (layerId: string, seed: number) => void
  toggleLock: (layerId: string, key: string) => void
  setRenderSetting: (key: keyof RenderSettings, value: number | string) => void

  // layers
  addLayerFromPreset: (presetId: string) => void
  duplicateLayer: (layerId: string) => void
  removeLayer: (layerId: string) => void
  toggleLayerEnabled: (layerId: string) => void
  setLayerBlend: (layerId: string, mode: BlendMode) => void
  setLayerOpacity: (layerId: string, opacity: number) => void
  reorderLayer: (layerId: string, dir: 'up' | 'down') => void
  selectLayer: (layerId: string) => void
  renameLayer: (layerId: string, name: string) => void

  // composition / presets / variations
  selectPreset: (presetId: string) => void
  randomize: () => void
  replaceRecipe: (
    recipe: EffectRecipe,
    opts?: { history?: boolean; seek?: boolean; keepPlayback?: boolean; selectFirst?: boolean; toast?: string },
  ) => void
  undo: () => void
  redo: () => void

  // playback
  patchAnimation: (patch: Partial<AnimationSettings>, opts?: { seek?: boolean; markDirty?: boolean }) => void
  setPlayhead: (normalizedTime: number, fromRenderer?: boolean) => void

  // snapshots / compare / variations
  createSnapshot: (name?: string) => void
  renameSnapshot: (id: string, name: string) => void
  deleteSnapshot: (id: string) => void
  restoreSnapshot: (id: string) => void
  startCompare: (recipe: EffectRecipe, label: string) => void
  exitCompare: () => void
  applyCompare: () => void
  openVariations: () => void
  regenerateVariations: () => void
  applyVariation: (id: string) => void

  // ui
  setUI: (patch: Partial<AppState['ui']>) => void
  openModal: (modal: ModalKind) => void
  closeModal: () => void
  setQuality: (quality: PreviewQuality) => void
  setInteractionEnabled: (enabled: boolean) => void
  setAudioReact: (enabled: boolean) => void
  setAudioIntensity: (value: number) => void
  setAudioStyle: (style: AudioReactionStyle) => void
  toggleGuides: () => void
  toggleFavorite: (presetId: string) => void
  reloadRenderer: () => void
}

let coalesceSeq = 0

export const useAppStore = create<AppState>()((set, get) => {
  let saveTimer: ReturnType<typeof setTimeout> | null = null
  let variationTokenCounter = 0

  const persistPrefs = () => {
    const ui = get().ui
    savePrefs({
      quality: ui.quality,
      interactionEnabled: ui.interactionEnabled,
      guides: ui.guides,
      favorites: ui.favorites,
      audioReact: ui.audioReact,
      audioIntensity: ui.audioIntensity,
      audioStyle: ui.audioStyle,
    })
  }

  const runSave = async (): Promise<void> => {
    const state = get()
    const project = state.project
    if (!project) return
    if (!state.storageAvailable) {
      set({ saveStatus: 'error' })
      return
    }
    const version = state.docVersion
    try {
      await projectRepo.put(project)
      const savedAt = new Date().toISOString()
      const fresh = get()
      const upToDate = fresh.docVersion === version
      const projects = fresh.projects.some((p) => p.id === project.id)
        ? fresh.projects.map((p) => (p.id === project.id ? project : p))
        : [project, ...fresh.projects]
      projects.sort(byUpdatedDesc)
      set({
        saveStatus: upToDate ? 'saved' : 'saving',
        lastSavedAt: savedAt,
        projects,
      })
      if (!upToDate) scheduleSave(500)
    } catch (err) {
      set({ saveStatus: 'error' })
      get().pushToast(`Autosave failed: ${errorMessage(err)}`, 'error')
    }
  }

  const scheduleSave = (delay = 650) => {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      saveTimer = null
      void runSave()
    }, delay)
  }

  /** Persist any pending changes of the current project immediately (used before switching). */
  const flushCurrent = async () => {
    if (saveTimer) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
    const s = get()
    if (s.project && s.storageAvailable) {
      try {
        const project = s.project
        await projectRepo.put(project)
        const projects = get().projects.map((p) => (p.id === project.id ? project : p))
        set({ projects, saveStatus: 'saved', lastSavedAt: new Date().toISOString() })
      } catch {
        // Autosave error is surfaced elsewhere; do not block project switching.
      }
    }
  }

  const commit = (
    mutator: (draft: EffectRecipe) => void,
    opts: { history?: boolean; coalesce?: string; markDirty?: boolean } = {},
  ) => {
    const state = get()
    const project = state.project
    if (!project) return
    const prev = project.recipe
    const next = structuredClone(prev)
    mutator(next)
    const now = new Date().toISOString()
    const nowMs = Date.now()
    const history = opts.history !== false
    let past = state.past
    let future = state.future
    let lastCoalesce = state.lastCoalesce
    if (history) {
      const canCoalesce =
        !!opts.coalesce &&
        !!lastCoalesce &&
        lastCoalesce.key === opts.coalesce &&
        nowMs - lastCoalesce.time < 900
      if (!canCoalesce) past = [...state.past.slice(-79), prev]
      future = []
      lastCoalesce = { key: opts.coalesce ?? `once:${nowMs}:${++coalesceSeq}`, time: nowMs }
    } else {
      lastCoalesce = null
    }
    const dirty = opts.markDirty !== false
    const ui = state.ui.compareRecipe ? { ...state.ui, compareRecipe: null, compareLabel: null, compareKind: null } : state.ui
    set({
      project: { ...project, recipe: next, updatedAt: now },
      past,
      future,
      lastCoalesce,
      ui,
      docVersion: dirty ? state.docVersion + 1 : state.docVersion,
      saveStatus: dirty ? 'saving' : state.saveStatus,
    })
    if (dirty) scheduleSave()
  }

  const loadProjectIntoState = (project: ArtProject, extra?: { modal?: ModalKind | undefined }) => {
    const s = get()
    const copy = structuredClone(project)
    set({
      project: copy,
      past: [],
      future: [],
      lastCoalesce: null,
      checkpoint: structuredClone(copy.recipe),
      saveStatus: s.storageAvailable ? 'saved' : 'error',
      lastSavedAt: s.storageAvailable ? copy.updatedAt : null,
      seekToken: s.seekToken + 1,
      variations: { loading: false, items: [], error: null, token: s.variations.token + 1 },
      ui: {
        ...s.ui,
        selectedLayerId: copy.recipe.layers[0]?.id ?? null,
        modal: extra?.modal ?? null,
        compareRecipe: null,
        compareLabel: null,
        compareKind: null,
        contextLost: false,
      },
    })
  }

  const findProject = async (id: string): Promise<ArtProject | undefined> => {
    return get().projects.find((p) => p.id === id) ?? (await projectRepo.get(id))
  }

  return {
    hydrated: false,
    storageAvailable: true,
    project: null,
    projects: [],
    past: [],
    future: [],
    lastCoalesce: null,
    checkpoint: null,
    saveStatus: 'idle',
    lastSavedAt: null,
    seekToken: 0,
    docVersion: 0,
    ui: {
      leftTab: 'presets',
      inspectorTab: 'controls',
      leftCollapsed: false,
      rightCollapsed: false,
      fullscreen: false,
      quality: 'balanced',
      interactionEnabled: true,
      guides: false,
      audioReact: false,
      audioIntensity: 1,
      audioStyle: DEFAULT_AUDIO_STYLE,
      selectedLayerId: null,
      modal: null,
      compareRecipe: null,
      compareLabel: null,
      compareKind: null,
      presetSearch: '',
      presetCategory: 'All',
      favorites: [],
      contextLost: false,
      rendererKey: 0,
      hoverHelp: null,
    },
    variations: { loading: false, items: [], error: null, token: 0 },
    toasts: [],

    init: async () => {
      if (get().hydrated) return
      const prefs = loadPrefs()
      let storageAvailable = true
      let projects: ArtProject[] = []
      try {
        projects = await projectRepo.list()
        if (projects.length === 0) {
          const starter = createStarterProject()
          await projectRepo.put(starter)
          projects = [starter]
        }
      } catch (err) {
        storageAvailable = false
        projects = [createStarterProject()]
        console.warn('IndexedDB unavailable, using in-memory projects:', err)
      }
      const current = projects[0]
      set((s) => ({
        hydrated: true,
        storageAvailable,
        projects,
        project: current,
        checkpoint: structuredClone(current.recipe),
        docVersion: 1,
        saveStatus: storageAvailable ? 'saved' : 'error',
        lastSavedAt: storageAvailable ? current.updatedAt : null,
        seekToken: s.seekToken + 1,
        ui: {
          ...s.ui,
          selectedLayerId: current.recipe.layers[0]?.id ?? null,
          quality: prefs.quality,
          interactionEnabled: prefs.interactionEnabled,
          guides: prefs.guides,
          audioReact: prefs.audioReact,
          audioIntensity: prefs.audioIntensity,
          audioStyle: prefs.audioStyle,
          favorites: prefs.favorites,
        },
      }))
      if (!storageAvailable) {
        get().pushToast('Browser storage is unavailable — projects will not persist after closing this tab.', 'warning')
      }
    },

    pushToast: (message, kind = 'info') => {
      const id = createId('toast')
      set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, message }] }))
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    // ---------------------------------------------------------------- projects
    newProject: async (presetId = DEFAULT_PRESET_ID) => {
      await flushCurrent()
      const preset = getPreset(presetId) ?? requirePreset(DEFAULT_PRESET_ID)
      const now = new Date().toISOString()
      const recipe = createRecipeFromPreset(preset.id, { seed: new Rng(Date.now() ^ Math.floor(Math.random() * 1e9)).int(10000, 999999) })
      const project: ArtProject = {
        schemaVersion: SCHEMA_VERSION,
        id: createId('proj'),
        name: `${preset.name} Study`,
        createdAt: now,
        updatedAt: now,
        basePresetId: preset.id,
        recipe,
        snapshots: [],
      }
      if (get().storageAvailable) {
        try {
          await projectRepo.put(project)
        } catch (err) {
          get().pushToast(`Could not save new project: ${errorMessage(err)}`, 'error')
        }
      }
      set((s) => ({ projects: [project, ...s.projects].sort(byUpdatedDesc) }))
      loadProjectIntoState(project)
      get().pushToast(`New project created from ${preset.name}`, 'success')
    },

    openProject: async (id) => {
      if (get().project?.id === id) {
        set((s) => ({ ui: { ...s.ui, modal: null } }))
        return
      }
      const source = await findProject(id)
      if (!source) {
        get().pushToast('That project could not be found.', 'error')
        return
      }
      await flushCurrent()
      loadProjectIntoState(source)
    },

    renameProject: (name) => {
      const s = get()
      const p = s.project
      if (!p) return
      const clean = name.trim().slice(0, 80)
      if (!clean || clean === p.name) return
      set({
        project: { ...p, name: clean, updatedAt: new Date().toISOString() },
        docVersion: s.docVersion + 1,
        saveStatus: 'saving',
      })
      scheduleSave(350)
    },

    duplicateProject: async (id) => {
      await flushCurrent()
      const source = await findProject(id)
      if (!source) {
        get().pushToast('That project could not be found.', 'error')
        return
      }
      const now = new Date().toISOString()
      const copy: ArtProject = {
        ...structuredClone(source),
        id: createId('proj'),
        name: `${source.name} copy`.slice(0, 80),
        createdAt: now,
        updatedAt: now,
      }
      if (get().storageAvailable) {
        try {
          await projectRepo.put(copy)
        } catch (err) {
          get().pushToast(`Could not duplicate project: ${errorMessage(err)}`, 'error')
          return
        }
      }
      set((s) => ({ projects: [copy, ...s.projects].sort(byUpdatedDesc) }))
      loadProjectIntoState(copy)
      get().pushToast(`Duplicated as "${copy.name}"`, 'success')
    },

    deleteProject: async (id) => {
      const s = get()
      const target = s.projects.find((p) => p.id === id)
      if (!target) return
      if (s.storageAvailable) {
        try {
          await projectRepo.remove(id)
        } catch (err) {
          get().pushToast(`Could not delete project: ${errorMessage(err)}`, 'error')
          return
        }
      }
      let projects = s.projects.filter((p) => p.id !== id)
      if (projects.length === 0) {
        const starter = createStarterProject('Chromatic Current — Studio Debut')
        if (s.storageAvailable) {
          try {
            await projectRepo.put(starter)
          } catch {
            // ignore
          }
        }
        projects = [starter]
      }
      set({ projects })
      if (s.project?.id === id) {
        loadProjectIntoState(projects[0])
      }
      set((st) => ({ ui: { ...st.ui, modal: null } }))
      get().pushToast(`Deleted "${target.name}"`, 'info')
    },

    importProject: async (text) => {
      try {
        const parsed = parseProjectFile(text)
        await flushCurrent()
        const s = get()
        let project = parsed
        if (s.projects.some((p) => p.id === project.id)) {
          project = { ...project, id: createId('proj'), name: `${project.name} (imported)`.slice(0, 80) }
        }
        project = { ...project, updatedAt: new Date().toISOString() }
        if (s.storageAvailable) {
          try {
            await projectRepo.put(project)
          } catch (err) {
            return { ok: false, error: `Could not store the imported project: ${errorMessage(err)}` }
          }
        }
        set((st) => ({ projects: [project, ...st.projects.filter((p) => p.id !== project.id)].sort(byUpdatedDesc) }))
        loadProjectIntoState(project)
        get().pushToast(`Imported "${project.name}"`, 'success')
        return { ok: true }
      } catch (err) {
        const msg =
          err instanceof ValidationError
            ? `Invalid project file: ${err.message}`
            : `Could not import project: ${errorMessage(err)}`
        get().pushToast(msg, 'error')
        return { ok: false, error: msg }
      }
    },

    saveNow: async () => {
      const s = get()
      if (!s.project) return
      if (saveTimer) {
        clearTimeout(saveTimer)
        saveTimer = null
      }
      set({ checkpoint: structuredClone(s.project.recipe) })
      await runSave()
      const after = get()
      if (after.saveStatus === 'saved') get().pushToast('Saved — checkpoint updated for Revert', 'success')
    },

    revertToCheckpoint: () => {
      const s = get()
      if (!s.checkpoint) {
        get().pushToast('No saved checkpoint yet — press Save to create one.', 'warning')
        return
      }
      get().replaceRecipe(structuredClone(s.checkpoint), {
        history: true,
        toast: 'Reverted to the last saved checkpoint. Undo is available.',
      })
    },

    // ---------------------------------------------------------------- editing
    setParam: (layerId, key, value) => {
      const s = get()
      const layer = s.project?.recipe.layers.find((l) => l.id === layerId)
      if (!layer) return
      const preset = requirePreset(layer.presetId)
      const desc = preset.params.find((d) => d.key === key)
      if (!desc) return

      if (key === 'paletteId') {
        const id = String(value)
        if (id === 'custom') {
          // keep current stops
        } else {
          const colors = getPaletteColors(id)
          commit(
            (d) => {
              const l = d.layers.find((x) => x.id === layerId)
              if (!l) return
              l.params.paletteId = id
              l.params.palette = colors
            },
            { coalesce: `param:${layerId}:paletteId` },
          )
        }
        return
      }
      if (key === 'palette') {
        const stops = (Array.isArray(value) ? value : []).map((c) => normalizeHexColor(String(c))).slice(0, 5)
        if (stops.length < 2) return
        commit(
          (d) => {
            const l = d.layers.find((x) => x.id === layerId)
            if (!l) return
            l.params.palette = stops
            l.params.paletteId = matchPaletteId(stops)
          },
          { coalesce: `param:${layerId}:palette` },
        )
        return
      }

      let clean: ParamValue = value
      if (desc.type === 'number') {
        let n = typeof value === 'number' ? value : Number(value)
        if (!Number.isFinite(n)) return
        n = clamp(n, desc.min ?? -Infinity, desc.max ?? Infinity)
        clean = n
      } else if (desc.type === 'boolean') {
        clean = value === true
      } else if (desc.type === 'select') {
        clean = String(value)
      }

      // Snap only on blur-ish steps? Live sliders provide valid steps; direct numeric input is clamped here.
      commit(
        (d) => {
          const l = d.layers.find((x) => x.id === layerId)
          if (!l) return
          l.params[key] = clean
        },
        { coalesce: `param:${layerId}:${key}` },
      )
    },

    resetParam: (layerId, key) => {
      const layer = get().project?.recipe.layers.find((l) => l.id === layerId)
      if (!layer) return
      const preset = requirePreset(layer.presetId)
      const desc = preset.params.find((d) => d.key === key)
      if (!desc) return
      commit((d) => {
        const l = d.layers.find((x) => x.id === layerId)
        if (!l) return
        if (key === 'paletteId') {
          l.params.paletteId = preset.defaultPaletteId
          l.params.palette = getPaletteColors(preset.defaultPaletteId)
        } else if (key === 'palette') {
          l.params.palette = getPaletteColors(preset.defaultPaletteId)
          l.params.paletteId = preset.defaultPaletteId
        } else {
          l.params[key] = Array.isArray(desc.defaultValue) ? [...desc.defaultValue] : desc.defaultValue
        }
      })
    },

    resetLayer: (layerId) => {
      const presetId = get().project?.recipe.layers.find((l) => l.id === layerId)?.presetId
      if (!presetId) return
      const preset = requirePreset(presetId)
      commit((d) => {
        const l = d.layers.find((x) => x.id === layerId)
        if (!l) return
        const fresh = createLayerFromPreset(presetId, { id: l.id, name: l.name, enabled: l.enabled, opacity: l.opacity, blendMode: l.blendMode, lockedParams: l.lockedParams })
        l.params = fresh.params
        l.seed = preset.defaultSeed
      })
      get().pushToast('Layer parameters reset to preset defaults', 'info')
    },

    resetRender: () => {
      commit((d) => {
        d.render = { ...DEFAULT_RENDER_SETTINGS }
        d.canvas.backgroundColor = DEFAULT_RENDER_SETTINGS.backgroundColor
      })
    },

    resetAll: () => {
      const layerId = get().ui.selectedLayerId
      commit((d) => {
        d.render = { ...DEFAULT_RENDER_SETTINGS }
        d.canvas.backgroundColor = DEFAULT_RENDER_SETTINGS.backgroundColor
        const l = layerId ? d.layers.find((x) => x.id === layerId) : undefined
        if (l) {
          const preset = requirePreset(l.presetId)
          const fresh = createLayerFromPreset(l.presetId, { id: l.id, name: l.name, enabled: l.enabled, opacity: l.opacity, blendMode: l.blendMode, lockedParams: l.lockedParams })
          l.params = fresh.params
          l.seed = preset.defaultSeed
        }
      })
      get().pushToast('Composition & selected layer reset', 'info')
    },

    randomizeSeed: (layerId) => {
      const seed = new Rng(Date.now() ^ Math.floor(Math.random() * 1e9)).int(10000, 999999)
      commit(
        (d) => {
          const l = d.layers.find((x) => x.id === layerId)
          if (l) l.seed = seed
        },
        { coalesce: `seed:${layerId}` },
      )
    },

    setSeed: (layerId, seed) => {
      const n = clamp(Math.round(Number.isFinite(seed) ? seed : 0), 0, 999999)
      commit(
        (d) => {
          const l = d.layers.find((x) => x.id === layerId)
          if (l) l.seed = n
        },
        { coalesce: `seed:${layerId}` },
      )
    },

    toggleLock: (layerId, key) => {
      commit(
        (d) => {
          const l = d.layers.find((x) => x.id === layerId)
          if (!l) return
          if (l.lockedParams.includes(key)) l.lockedParams = l.lockedParams.filter((k) => k !== key)
          else l.lockedParams = [...l.lockedParams, key]
        },
        { history: false },
      )
    },

    setRenderSetting: (key, value) => {
      if (key === 'backgroundColor') {
        const hex = normalizeHexColor(String(value))
        commit(
          (d) => {
            d.render.backgroundColor = hex
            d.canvas.backgroundColor = hex
          },
          { coalesce: 'render:backgroundColor' },
        )
        return
      }
      const range = RENDER_RANGES[key]
      if (!range) return
      const n = clamp(Number(value), range[0], range[1])
      if (!Number.isFinite(n)) return
      commit(
        (d) => {
          ;(d.render as unknown as Record<string, number>)[key] = n
        },
        { coalesce: `render:${key}` },
      )
    },

    // ---------------------------------------------------------------- layers
    addLayerFromPreset: (presetId) => {
      const s = get()
      const p = s.project
      if (!p) return
      if (p.recipe.layers.length >= MAX_LAYERS) {
        get().pushToast(`Layer limit reached (${MAX_LAYERS}). Remove a layer before adding another.`, 'warning')
        return
      }
      const preset = getPreset(presetId)
      if (!preset) return
      const newLayer = createLayerFromPreset(presetId, {
        seed: new Rng(Date.now() ^ Math.floor(Math.random() * 1e9)).int(10000, 999999),
        blendMode: 'screen',
        opacity: 0.85,
      })
      commit((d) => {
        d.layers.push(newLayer)
      })
      set({ ui: { ...get().ui, selectedLayerId: newLayer.id, inspectorTab: 'layers' } })
      get().pushToast(`Added ${preset.name} as a Screen layer`, 'success')
    },

    duplicateLayer: (layerId) => {
      const s = get()
      const layers = s.project?.recipe.layers ?? []
      const idx = layers.findIndex((l) => l.id === layerId)
      if (idx < 0) return
      if (layers.length >= MAX_LAYERS) {
        get().pushToast(`Layer limit reached (${MAX_LAYERS}).`, 'warning')
        return
      }
      const copy: EffectLayer = {
        ...structuredClone(layers[idx]),
        id: createId('layer'),
        name: `${layers[idx].name} copy`.slice(0, 80),
      }
      commit((d) => {
        const i = d.layers.findIndex((l) => l.id === layerId)
        d.layers.splice(i + 1, 0, copy)
      })
      set({ ui: { ...get().ui, selectedLayerId: copy.id } })
    },

    removeLayer: (layerId) => {
      const s = get()
      const layers = s.project?.recipe.layers ?? []
      if (layers.length <= 1) {
        get().pushToast('A composition needs at least one layer. Disable it instead if you want to hide it.', 'warning')
        return
      }
      const idx = layers.findIndex((l) => l.id === layerId)
      if (idx < 0) return
      const fallback = layers[idx + 1] ?? layers[idx - 1]
      commit((d) => {
        d.layers = d.layers.filter((l) => l.id !== layerId)
      })
      if (s.ui.selectedLayerId === layerId) {
        set({ ui: { ...get().ui, selectedLayerId: fallback?.id ?? null } })
      }
    },

    toggleLayerEnabled: (layerId) => {
      commit((d) => {
        const l = d.layers.find((x) => x.id === layerId)
        if (l) l.enabled = !l.enabled
      })
    },

    setLayerBlend: (layerId, mode) => {
      commit((d) => {
        const l = d.layers.find((x) => x.id === layerId)
        if (l) l.blendMode = mode
      })
    },

    setLayerOpacity: (layerId, opacity) => {
      const v = clamp(opacity, 0, 1)
      commit(
        (d) => {
          const l = d.layers.find((x) => x.id === layerId)
          if (l) l.opacity = v
        },
        { coalesce: `opacity:${layerId}` },
      )
    },

    reorderLayer: (layerId, dir) => {
      const layers = get().project?.recipe.layers ?? []
      const i = layers.findIndex((l) => l.id === layerId)
      const j = dir === 'up' ? i + 1 : i - 1
      if (i < 0 || j < 0 || j >= layers.length) return
      commit((d) => {
        const [moved] = d.layers.splice(i, 1)
        d.layers.splice(j, 0, moved)
      })
    },

    selectLayer: (layerId) => {
      set((s) => ({ ui: { ...s.ui, selectedLayerId: layerId } }))
    },

    renameLayer: (layerId, name) => {
      const clean = name.trim().slice(0, 80)
      if (!clean) return
      commit(
        (d) => {
          const l = d.layers.find((x) => x.id === layerId)
          if (l) l.name = clean
        },
        { history: false },
      )
    },

    // ---------------------------------------------------------------- composition
    selectPreset: (presetId) => {
      const preset = getPreset(presetId)
      if (!preset) return
      const recipe = createRecipeFromPreset(presetId, { normalizedTime: 0, playing: true })
      get().replaceRecipe(recipe, { history: true, seek: true, selectFirst: true })
      set((s) => ({ ui: { ...s.ui, inspectorTab: 'controls', modal: null } }))
    },

    randomize: () => {
      const s = get()
      if (!s.project) return
      const rng = new Rng(Date.now() ^ Math.floor(Math.random() * 1e9))
      const next = randomizeRecipe(s.project.recipe, rng.int(1, 2147483000), {
        strength: 0.5,
        paletteChance: 0.45,
      })
      if (JSON.stringify(next) === JSON.stringify(s.project.recipe)) {
        get().pushToast('Everything is locked — unlock a parameter or seed to vary it.', 'warning')
        return
      }
      get().replaceRecipe(next, { history: true, keepPlayback: true })
    },

    replaceRecipe: (recipe, opts = {}) => {
      const s = get()
      const p = s.project
      if (!p) return
      let clean: EffectRecipe
      try {
        clean = sanitizeRecipe(recipe)
      } catch (err) {
        get().pushToast(`Recipe rejected: ${errorMessage(err)}`, 'error')
        return
      }
      const prev = p.recipe
      const history = opts.history !== false
      const past = history ? [...s.past.slice(-79), prev] : s.past
      const future = history ? [] : s.future
      if (opts.keepPlayback) {
        clean.animation = { ...prev.animation }
      }
      const now = new Date().toISOString()
      const basePresetId = clean.basePresetId && getPreset(clean.basePresetId) ? clean.basePresetId : p.basePresetId
      const layerStillThere = clean.layers.some((l) => l.id === s.ui.selectedLayerId)
      set({
        project: { ...p, recipe: clean, updatedAt: now, basePresetId },
        past,
        future,
        lastCoalesce: null,
        docVersion: s.docVersion + 1,
        saveStatus: 'saving',
        seekToken: opts.seek ? s.seekToken + 1 : s.seekToken,
        ui: {
          ...s.ui,
          selectedLayerId: opts.selectFirst || !layerStillThere ? (clean.layers[0]?.id ?? null) : s.ui.selectedLayerId,
          compareRecipe: null,
          compareLabel: null,
          compareKind: null,
        },
      })
      scheduleSave()
      if (opts.toast) get().pushToast(opts.toast, 'success')
    },

    undo: () => {
      const s = get()
      const p = s.project
      if (!p || s.past.length === 0) return
      const prev = s.past[s.past.length - 1]
      const restored = structuredClone(prev)
      // Keep playback clock/transport settings as they are now.
      restored.animation = { ...p.recipe.animation }
      const selectedStillThere = restored.layers.some((l) => l.id === s.ui.selectedLayerId)
      set({
        project: { ...p, recipe: restored, updatedAt: new Date().toISOString() },
        past: s.past.slice(0, -1),
        future: [p.recipe, ...s.future].slice(0, 80),
        lastCoalesce: null,
        docVersion: s.docVersion + 1,
        saveStatus: 'saving',
        ui: {
          ...s.ui,
          selectedLayerId: selectedStillThere ? s.ui.selectedLayerId : (restored.layers[0]?.id ?? null),
          compareRecipe: null,
          compareLabel: null,
          compareKind: null,
        },
      })
      scheduleSave()
    },

    redo: () => {
      const s = get()
      const p = s.project
      if (!p || s.future.length === 0) return
      const next = s.future[0]
      const restored = structuredClone(next)
      restored.animation = { ...p.recipe.animation }
      const selectedStillThere = restored.layers.some((l) => l.id === s.ui.selectedLayerId)
      set({
        project: { ...p, recipe: restored, updatedAt: new Date().toISOString() },
        past: [...s.past.slice(-79), p.recipe],
        future: s.future.slice(1),
        lastCoalesce: null,
        docVersion: s.docVersion + 1,
        saveStatus: 'saving',
        ui: {
          ...s.ui,
          selectedLayerId: selectedStillThere ? s.ui.selectedLayerId : (restored.layers[0]?.id ?? null),
          compareRecipe: null,
          compareLabel: null,
          compareKind: null,
        },
      })
      scheduleSave()
    },

    // ---------------------------------------------------------------- playback
    patchAnimation: (patch, opts = {}) => {
      const s = get()
      const p = s.project
      if (!p) return
      const prev = p.recipe.animation
      const anim = { ...prev, ...patch }
      anim.speed = clamp(anim.speed, 0.05, 8)
      anim.durationSeconds = clamp(anim.durationSeconds, 2, 60)
      anim.normalizedTime = clamp(anim.normalizedTime, 0, 1)
      const dirty = opts.markDirty !== false
      set({
        project: { ...p, recipe: { ...p.recipe, animation: anim } },
        seekToken: opts.seek ? s.seekToken + 1 : s.seekToken,
        docVersion: dirty ? s.docVersion + 1 : s.docVersion,
        saveStatus: dirty ? 'saving' : s.saveStatus,
      })
      if (dirty) scheduleSave()
    },

    setPlayhead: (normalizedTime, fromRenderer = false) => {
      const s = get()
      const p = s.project
      if (!p) return
      const t = clamp(normalizedTime, 0, 1)
      set({
        project: { ...p, recipe: { ...p.recipe, animation: { ...p.recipe.animation, normalizedTime: t } } },
        seekToken: fromRenderer ? s.seekToken : s.seekToken + 1,
      })
    },

    // ---------------------------------------------------------------- snapshots & compare
    createSnapshot: (name) => {
      const s = get()
      const p = s.project
      if (!p) return
      const id = createId('snap')
      const snap: ArtSnapshot = {
        id,
        name: (name?.trim() || `Snapshot ${p.snapshots.length + 1}`).slice(0, 80),
        createdAt: new Date().toISOString(),
        recipe: structuredClone(p.recipe),
      }
      set({
        project: { ...p, snapshots: [...p.snapshots, snap], updatedAt: new Date().toISOString() },
        docVersion: s.docVersion + 1,
        saveStatus: 'saving',
      })
      scheduleSave()
      get().pushToast(`Snapshot "${snap.name}" saved`, 'success')
      // Render a thumbnail asynchronously so snapshotting stays instant.
      setTimeout(() => {
        try {
          const thumb = renderThumbnail(snap.recipe, 384, 240, snap.recipe.animation.normalizedTime, 'balanced')
          const st = get()
          const cur = st.project
          if (!cur || cur.id !== p.id || !cur.snapshots.some((x) => x.id === id)) return
          set({
            project: {
              ...cur,
              snapshots: cur.snapshots.map((x) => (x.id === id ? { ...x, thumbnail: thumb } : x)),
            },
            docVersion: st.docVersion + 1,
            saveStatus: 'saving',
          })
          scheduleSave(300)
        } catch (err) {
          console.warn('Snapshot thumbnail failed:', err)
        }
      }, 40)
    },

    renameSnapshot: (id, name) => {
      const s = get()
      const p = s.project
      if (!p) return
      const clean = name.trim().slice(0, 80)
      if (!clean) return
      set({
        project: { ...p, snapshots: p.snapshots.map((x) => (x.id === id ? { ...x, name: clean } : x)), updatedAt: new Date().toISOString() },
        docVersion: s.docVersion + 1,
        saveStatus: 'saving',
      })
      scheduleSave()
    },

    deleteSnapshot: (id) => {
      const s = get()
      const p = s.project
      if (!p) return
      set({
        project: { ...p, snapshots: p.snapshots.filter((x) => x.id !== id), updatedAt: new Date().toISOString() },
        docVersion: s.docVersion + 1,
        saveStatus: 'saving',
      })
      scheduleSave()
    },

    restoreSnapshot: (id) => {
      const s = get()
      const snap = s.project?.snapshots.find((x) => x.id === id)
      if (!snap) return
      get().replaceRecipe(structuredClone(snap.recipe), {
        history: true,
        seek: true,
        toast: `Restored "${snap.name}" — undo is available`,
      })
      set((st) => ({ ui: { ...st.ui, modal: null } }))
    },

    startCompare: (recipe, label) => {
      set((s) => ({ ui: { ...s.ui, compareRecipe: structuredClone(recipe), compareLabel: label, compareKind: 'manual' } }))
    },

    exitCompare: () => {
      set((s) => ({ ui: { ...s.ui, compareRecipe: null, compareLabel: null, compareKind: null } }))
    },

    applyCompare: () => {
      const s = get()
      if (!s.ui.compareRecipe) return
      const label = s.ui.compareLabel ?? 'comparison'
      get().replaceRecipe(structuredClone(s.ui.compareRecipe), {
        history: true,
        keepPlayback: true,
        toast: `Applied "${label}" — the previous state is in Undo`,
      })
    },

    openVariations: () => {
      set((s) => ({ ui: { ...s.ui, modal: 'variations' } }))
      get().regenerateVariations()
    },

    regenerateVariations: () => {
      const s = get()
      const p = s.project
      if (!p) return
      const token = ++variationTokenCounter + s.variations.token * 0
      const seed = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`
      const items: VariationItem[] = generateLocalVariations(p.recipe, seed, 4).map((v) => ({
        id: v.id,
        label: v.label,
        hint: v.hint,
        recipe: v.recipe,
      }))
      set({ variations: { loading: true, items, error: null, token } })
      void (async () => {
        try {
          for (const item of items) {
            await new Promise((r) => setTimeout(r, 0))
            if (get().variations.token !== token) return
            try {
              const thumb = renderThumbnail(item.recipe, 320, 200, 0.36, 'balanced')
              if (get().variations.token !== token) return
              set((st) => ({
                variations: {
                  ...st.variations,
                  items: st.variations.items.map((i) => (i.id === item.id ? { ...i, thumbnail: thumb } : i)),
                },
              }))
            } catch (err) {
              console.warn('Variation preview failed:', err)
            }
          }
          if (get().variations.token === token) {
            set((st) => ({ variations: { ...st.variations, loading: false } }))
          }
        } catch (err) {
          if (get().variations.token === token) {
            set((st) => ({ variations: { ...st.variations, loading: false, error: errorMessage(err) } }))
          }
        }
      })()
    },

    applyVariation: (id) => {
      const s = get()
      const item = s.variations.items.find((i) => i.id === id)
      if (!item) return
      set((st) => ({ variations: { ...st.variations, token: st.variations.token + 1 } }))
      get().replaceRecipe(structuredClone(item.recipe), {
        history: true,
        keepPlayback: true,
        selectFirst: false,
        toast: `Applied variation "${item.label}" — undo is available`,
      })
      set((st) => ({ ui: { ...st.ui, modal: null } }))
    },

    // ---------------------------------------------------------------- ui
    setUI: (patch) => set((s) => ({ ui: { ...s.ui, ...patch } })),

    openModal: (modal) => set((s) => ({ ui: { ...s.ui, modal } })),

    closeModal: () => {
      const modal = get().ui.modal
      if (modal === 'variations') {
        set((s) => ({ variations: { ...s.variations, token: s.variations.token + 1 } }))
      }
      set((s) => ({ ui: { ...s.ui, modal: null } }))
    },

    setQuality: (quality) => {
      set((s) => ({ ui: { ...s.ui, quality } }))
      persistPrefs()
    },

    setInteractionEnabled: (enabled) => {
      set((s) => ({ ui: { ...s.ui, interactionEnabled: enabled } }))
      persistPrefs()
    },

    setAudioReact: (enabled) => {
      set((s) => ({ ui: { ...s.ui, audioReact: enabled } }))
      persistPrefs()
    },

    setAudioIntensity: (value) => {
      const v = clamp(Number.isFinite(value) ? value : 1, 0.2, 2)
      set((s) => ({ ui: { ...s.ui, audioIntensity: v } }))
      persistPrefs()
    },

    setAudioStyle: (style) => {
      if (!isAudioReactionStyle(style)) return
      set((s) => ({ ui: { ...s.ui, audioStyle: style } }))
      persistPrefs()
    },

    toggleGuides: () => {
      set((s) => ({ ui: { ...s.ui, guides: !s.ui.guides } }))
      persistPrefs()
    },

    toggleFavorite: (presetId) => {
      set((s) => {
        const has = s.ui.favorites.includes(presetId)
        return { ui: { ...s.ui, favorites: has ? s.ui.favorites.filter((f) => f !== presetId) : [...s.ui.favorites, presetId] } }
      })
      persistPrefs()
    },

    reloadRenderer: () => {
      set((s) => ({ ui: { ...s.ui, contextLost: false, rendererKey: s.ui.rendererKey + 1 } }))
      get().pushToast('Renderer reloaded', 'info')
    },
  }
})

// ---- selectors / small helpers -------------------------------------------------

export function selectSelectedLayer(state: AppState): EffectLayer | null {
  const layers = state.project?.recipe.layers ?? []
  return layers.find((l) => l.id === state.ui.selectedLayerId) ?? layers[0] ?? null
}

export const DEFAULT_ANIMATION_FOR_TESTS = DEFAULT_ANIMATION
export const RENDER_CONTROLS_FOR_UI = RENDER_CONTROLS
export const CURATED_PALETTES_FOR_UI = CURATED_PALETTES

// Re-export helpers used by UI components without importing effects modules directly.
export { getParamDescriptor, roundToStep }
