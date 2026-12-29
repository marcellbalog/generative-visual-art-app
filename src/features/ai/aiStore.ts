import { create } from 'zustand'
import type { EffectRecipe } from '../../types'
import { useAppStore } from '../../state/store'
import { createId } from '../../utils/id'
import { renderThumbnail } from '../../graphics/export/offscreen'
import { AiApiError, aiApi } from './api'
import { buildAiCatalog } from './catalog'
import {
  applyAiModification,
  buildRecipeFromAiCreate,
  buildRecipesFromAiVariations,
  describeLayerChanges,
} from './recipeBuilder'
import type {
  AiCreateEnvelope,
  AiModifyEnvelope,
  AiRecipeResponse,
  ModelOption,
  ProviderStatus,
} from './types'

export type AiMode = 'create' | 'modify' | 'variation' | 'explain' | 'directions'

export interface AiDraft {
  id: string
  kind: 'recipe' | 'variations'
  mode: 'create' | 'modify' | 'variation'
  recipe?: EffectRecipe
  variations?: EffectRecipe[]
  variationThumbnails?: (string | undefined)[]
  selectedVariation?: number
  title: string
  description: string
  note?: string
  changes?: string[]
  provider: string
  modelLabel?: string
  simulated: boolean
}

export interface AiChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  provider?: string
  simulated?: boolean
  at: number
}

interface LastRequest {
  mode: AiMode
  prompt: string
}

interface AiState {
  status: ProviderStatus | null
  statusLoading: boolean
  bridgeReachable: boolean
  bridgeError: string | null
  models: ModelOption[]
  selectedModel: string
  selectedVariant: string
  connectionOpen: boolean
  serverUrlInput: string
  passwordInput: string
  configSaving: boolean
  testMessage: { kind: 'success' | 'error' | 'info'; text: string } | null

  mode: AiMode
  prompt: string
  loading: boolean
  error: string | null
  draft: AiDraft | null
  messages: AiChatMessage[]
  requestId: string | null
  lastRequest: LastRequest | null

  checkStatus: (force?: boolean) => Promise<void>
  loadModels: () => Promise<void>
  testConnection: () => Promise<void>
  saveConnection: (opts?: { clearPassword?: boolean }) => Promise<void>
  setField: (patch: Partial<Pick<AiState, 'serverUrlInput' | 'passwordInput' | 'prompt' | 'connectionOpen'>>) => void
  setModel: (key: string) => void
  setVariant: (variant: string) => void
  setMode: (mode: AiMode) => void
  submit: () => Promise<void>
  cancel: () => Promise<void>
  retry: () => Promise<void>
  applyDraft: (variationIndex?: number) => void
  discardDraft: () => void
  selectVariation: (index: number) => void
  dismissMessages: () => void
}

let abortController: AbortController | null = null
let thumbToken = 0
let draftSeq = 0

function modelKey(m: { providerID: string; modelID: string }): string {
  return `${m.providerID}|${m.modelID}`
}

function defaultPromptFor(mode: AiMode): string {
  if (mode === 'variation') return 'Give me four fresh variations of this composition.'
  if (mode === 'explain') return 'Explain how this composition works.'
  if (mode === 'directions') return 'Suggest three directions that would make this feel more cinematic without making it brighter.'
  return ''
}

export const useAiStore = create<AiState>()((set, get) => {
  const renderVariationThumbnails = (token: number, draftId: string, variations: EffectRecipe[]) => {
    void (async () => {
      for (let i = 0; i < variations.length; i++) {
        await new Promise((r) => setTimeout(r, 0))
        if (token !== thumbToken) return
        try {
          const thumb = renderThumbnail(variations[i], 288, 180, 0.36, 'balanced')
          if (token !== thumbToken) return
          set((s) => {
            if (!s.draft || s.draft.id !== draftId) return {}
            const arr = [...(s.draft.variationThumbnails ?? [])]
            arr[i] = thumb
            return { draft: { ...s.draft, variationThumbnails: arr } }
          })
        } catch (err) {
          console.warn('AI variation thumbnail failed', err)
        }
      }
    })()
  }

  const toModelPayload = (): { providerID: string; modelID: string; variant?: string } | undefined => {
    const sel = get().selectedModel
    if (!sel) return undefined
    const [providerID, modelID] = sel.split('|')
    if (!providerID || !modelID) return undefined
    const variant = get().selectedVariant
    return variant && variant !== 'default' ? { providerID, modelID, variant } : { providerID, modelID }
  }

  return {
    status: null,
    statusLoading: false,
    bridgeReachable: true,
    bridgeError: null,
    models: [],
    selectedModel: '',
    selectedVariant: '',
    connectionOpen: false,
    serverUrlInput: '',
    passwordInput: '',
    configSaving: false,
    testMessage: null,

    mode: 'create',
    prompt: '',
    loading: false,
    error: null,
    draft: null,
    messages: [],
    requestId: null,
    lastRequest: null,

    checkStatus: async (force = false) => {
      set({ statusLoading: true })
      try {
        const status = await aiApi.status(force)
        set((s) => ({
          status,
          bridgeReachable: true,
          bridgeError: null,
          statusLoading: false,
          serverUrlInput: s.serverUrlInput || status.configuredUrl || '',
          selectedModel:
            status.defaultModel && !s.selectedModel
              ? modelKey(status.defaultModel)
              : s.selectedModel,
        }))
        if (status.connected) await get().loadModels()
        else set({ models: [] })
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        set({ status: null, bridgeReachable: false, bridgeError: message, statusLoading: false, models: [] })
      }
    },

    loadModels: async () => {
      try {
        const out = await aiApi.models()
        set((s) => {
          const keys = out.models.map(modelKey)
          const def = out.defaultModel ?? out.models[0] ?? null
          const selected = keys.includes(s.selectedModel) ? s.selectedModel : def ? modelKey(def) : ''
          return { models: out.models, selectedModel: selected, status: out.status, bridgeReachable: true, bridgeError: null }
        })
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        set({ models: [], bridgeError: message })
      }
    },

    testConnection: async () => {
      set({ statusLoading: true, testMessage: null })
      try {
        const status = await aiApi.test()
        set({ status, bridgeReachable: true, bridgeError: null, statusLoading: false })
        if (status.connected) {
          await get().loadModels()
          set({
            testMessage: {
              kind: 'success',
              text:
                status.mode === 'mock'
                  ? 'Mock provider is active (development only — responses are simulated).'
                  : status.backend === 'service' || (status.source ?? '').startsWith('service')
                    ? `Connected to the OpenCode app${status.version ? ` (v${status.version})` : ''}. ${status.defaultModel ? `Default model: ${status.defaultModel.label}.` : 'No default model reported — pick one below.'}`
                    : `Connected to ${status.serverUrl}. ${status.defaultModel ? `Default model: ${status.defaultModel.label}.` : 'No default model reported — pick one below.'}`,
            },
          })
        } else {
          set({ models: [], testMessage: { kind: 'error', text: status.message } })
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        set({ statusLoading: false, bridgeReachable: false, bridgeError: message, testMessage: { kind: 'error', text: message } })
      }
    },

    saveConnection: async (opts) => {
      const st = get()
      set({ configSaving: true, testMessage: null })
      try {
        const body: { serverUrl?: string | null; password?: string | null } = {
          serverUrl: st.serverUrlInput.trim() ? st.serverUrlInput.trim() : null,
        }
        if (opts?.clearPassword) body.password = null
        else if (st.passwordInput.trim()) body.password = st.passwordInput.trim()
        await aiApi.saveConfig(body)
        // Never keep the password in the browser after handing it to the local bridge.
        set({ configSaving: false, passwordInput: '', bridgeReachable: true, bridgeError: null })
        await get().testConnection()
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        set({ configSaving: false, testMessage: { kind: 'error', text: message } })
      }
    },

    setField: (patch) => set((s) => ({ ...s, ...patch })),

    setModel: (key) => set({ selectedModel: key, selectedVariant: '' }),

    setVariant: (variant) => set({ selectedVariant: variant }),

    setMode: (mode) => {
      const st = get()
      if (st.mode === mode) return
      if (st.draft) get().discardDraft()
      set({ mode, error: null })
    },

    submit: async () => {
      const st = get()
      const app = useAppStore.getState()
      const recipe = app.project?.recipe
      if (!recipe) return
      const mode = st.mode
      const prompt = st.prompt.trim()
      if (mode !== 'explain' && mode !== 'directions' && mode !== 'variation' && !prompt) {
        set({ error: 'Describe what you want to create or change first.' })
        return
      }
      if (st.loading) return
      const requestId = createId('req')
      const controller = new AbortController()
      abortController = controller
      const selectedLayerId = app.ui.selectedLayerId ?? recipe.layers[0]?.id ?? undefined
      const model = toModelPayload()
      const catalog = buildAiCatalog()

      // Discard any previous draft preview before generating a new one.
      if (st.draft) get().discardDraft()
      set({ loading: true, error: null, requestId, lastRequest: { mode, prompt } })

      try {
        if (mode === 'create' || mode === 'modify' || mode === 'variation') {
          const effectivePrompt = prompt || defaultPromptFor(mode)
          const body: Record<string, unknown> = { mode, prompt: effectivePrompt, catalog, model, requestId }
          if (mode === 'modify') body.context = { recipe, selectedLayerId }
          if (mode === 'variation') body.context = { recipe }
          const res: AiRecipeResponse = await aiApi.recipe(body, controller.signal)
          const modelLabel = res.model?.label
          const draftId = createId('draft')
          let draft: AiDraft
          if (mode === 'create') {
            const env = res.result as AiCreateEnvelope
            const built = buildRecipeFromAiCreate(env, recipe)
            draft = {
              id: draftId,
              kind: 'recipe',
              mode,
              recipe: built,
              title: built.title,
              description: built.description ?? env.description ?? '',
              note: env.note,
              provider: res.provider,
              modelLabel,
              simulated: res.simulated,
            }
          } else if (mode === 'modify') {
            const env = res.result as AiModifyEnvelope
            const targetLayerId = env.layerId || selectedLayerId || ''
            const beforeLayer = recipe.layers.find((l) => l.id === targetLayerId)
            const built = applyAiModification(recipe, targetLayerId, { ...(env.patch ?? {}), title: env.title, description: env.description })
            const afterLayer = built.layers.find((l) => l.id === targetLayerId) ?? built.layers[0]
            draft = {
              id: draftId,
              kind: 'recipe',
              mode,
              recipe: built,
              title: built.title,
              description: env.description ?? env.note ?? 'Targeted edit to the selected layer.',
              note: env.note,
              changes: describeLayerChanges(beforeLayer, afterLayer),
              provider: res.provider,
              modelLabel,
              simulated: res.simulated,
            }
          } else {
            const result = res.result as { recipes: AiCreateEnvelope[] }
            const recipes = buildRecipesFromAiVariations(result.recipes ?? [], recipe)
            draft = {
              id: draftId,
              kind: 'variations',
              mode,
              variations: recipes,
              variationThumbnails: [undefined, undefined, undefined, undefined],
              selectedVariation: 0,
              title: 'Four AI variations',
              description: effectivePrompt,
              provider: res.provider,
              modelLabel,
              simulated: res.simulated,
            }
          }
          draftSeq++
          thumbToken++
          set({ loading: false, requestId: null, draft })
          const previewRecipe = draft.recipe ?? draft.variations?.[0] ?? null
          app.setUI({
            compareRecipe: previewRecipe,
            compareLabel: draft.kind === 'variations' ? 'AI draft · Variation 1' : `AI draft · ${draft.title}`,
            compareKind: 'ai',
          })
          if (draft.kind === 'variations' && draft.variations) {
            renderVariationThumbnails(thumbToken, draft.id, draft.variations)
          }
        } else {
          const res = await aiApi.explain(
            {
              mode,
              prompt: prompt || defaultPromptFor(mode),
              catalog,
              context: { recipe, selectedLayerId },
              model,
              requestId,
            },
            controller.signal,
          )
          const userMsg: AiChatMessage = {
            id: createId('msg'),
            role: 'user',
            text: prompt || (mode === 'explain' ? 'Explain this composition.' : 'Suggest three creative directions.'),
            at: Date.now(),
          }
          const assistantMsg: AiChatMessage = {
            id: createId('msg'),
            role: 'assistant',
            text: res.text,
            provider: res.provider,
            simulated: res.simulated,
            at: Date.now(),
          }
          set((s) => ({
            loading: false,
            requestId: null,
            prompt: '',
            messages: [...s.messages.slice(-10), userMsg, assistantMsg].slice(-12),
          }))
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        const cancelled = err instanceof AiApiError && (err.status === 499 || /cancel/i.test(message))
        set({ loading: false, requestId: null, error: cancelled ? null : message })
      } finally {
        if (abortController === controller) abortController = null
      }
    },

    cancel: async () => {
      const { requestId } = get()
      if (requestId) void aiApi.cancel(requestId)
      try {
        abortController?.abort()
      } catch {
        // ignore
      }
      set({ loading: false, requestId: null, error: null })
    },

    retry: async () => {
      const last = get().lastRequest
      if (!last) return
      // Restore the prompt so submit sends the same request.
      set({ prompt: last.prompt, mode: last.mode, error: null })
      await get().submit()
    },

    applyDraft: (variationIndex) => {
      const st = get()
      const draft = st.draft
      const app = useAppStore.getState()
      if (!draft || !app.project) return
      let target: EffectRecipe | undefined
      if (draft.kind === 'recipe') {
        target = draft.recipe
      } else {
        const idx = variationIndex ?? draft.selectedVariation ?? 0
        target = draft.variations?.[idx]
      }
      if (!target) return
      const next: EffectRecipe = { ...structuredClone(target), animation: { ...app.project.recipe.animation } }
      app.replaceRecipe(next, {
        history: true,
        keepPlayback: true,
        toast:
          draft.kind === 'variations'
            ? `Applied AI variation ${(variationIndex ?? draft.selectedVariation ?? 0) + 1} — Undo is available`
            : `Applied AI draft "${draft.title}" — Undo is available`,
      })
      thumbToken++
      set({ draft: null, error: null })
    },

    discardDraft: () => {
      thumbToken++
      const app = useAppStore.getState()
      if (app.ui.compareKind === 'ai') {
        app.setUI({ compareRecipe: null, compareLabel: null, compareKind: null })
      }
      set({ draft: null })
    },

    selectVariation: (index) => {
      const st = get()
      const draft = st.draft
      if (!draft || draft.kind !== 'variations' || !draft.variations?.[index]) return
      set({ draft: { ...draft, selectedVariation: index } })
      const app = useAppStore.getState()
      app.setUI({
        compareRecipe: draft.variations[index],
        compareLabel: `AI draft · Variation ${index + 1}`,
        compareKind: 'ai',
      })
    },

    dismissMessages: () => set({ messages: [] }),
  }
})

// Clear AI drafts / cancel in-flight generations when the user switches projects.
let lastProjectId: string | null = null
useAppStore.subscribe((s) => {
  const id = s.project?.id ?? null
  if (id !== lastProjectId) {
    const first = lastProjectId === null
    lastProjectId = id
    if (!first) {
      const ai = useAiStore.getState()
      if (ai.draft) ai.discardDraft()
      if (ai.loading) void ai.cancel()
    }
  }
})
