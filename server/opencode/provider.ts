// OpenCode creative-assistant provider (server-side bridge).
// Uses the official @opencode-ai/sdk client to talk to a local OpenCode server.
// Authentication (server URL/password) stays in this Node process and is never
// sent to the browser or written into project files.

import { mkdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { createOpencodeClient, type OpencodeClient } from '@opencode-ai/sdk'
import {
  extractJsonObject,
  validateCatalog,
  validateCreateEnvelope,
  validateModifyEnvelope,
  validateVariationEnvelope,
  type Catalog,
  type ModifyContextRecipe,
  type NormalizedLayer,
} from '../schemas.js'
import {
  basicAuthHeader,
  discoverServerCandidates,
  passwordForCandidate,
  type ServerCandidate,
  type StoredBridgeConfig,
} from './service-discovery.js'
import {
  AI_SYSTEM_PROMPT,
  catalogSummary,
  createPrompt,
  explainPrompt,
  modifyPrompt,
  variationPrompt,
} from './prompts.js'
import {
  mockCreateRecipe,
  mockExplain,
  mockModifyRecipe,
  mockVariations,
} from './mock.js'
import {
  discoverLocalService,
  friendlyOpenCodeError,
  mapServiceModels,
  OPENCODE_NOT_RUNNING,
  serviceProviderLabel,
  type LocalServiceConnection,
  type RawServiceModel,
} from './localservice.js'

export type AssistantMode = 'opencode' | 'mock'
export type ConnectionStateName = 'connected' | 'needs-password' | 'not-running' | 'unreachable' | 'mock' | 'error'

export interface ModelOption {
  providerID: string
  modelID: string
  label: string
  /** Provider/group label shown in the model picker. */
  providerName: string
  /** Optional tags (free, beta, API credits...) supplied by the local OpenCode service. */
  tags?: string[]
  /** Effort / reasoning variants exposed by the model, if any. */
  variants?: string[]
  defaultVariant?: string
  status?: string
}

type ModelRequest = { providerID: string; modelID: string; variant?: string }

interface ServiceSnapshot {
  conn: LocalServiceConnection
  version: string | null
  models: ModelOption[]
  defaultModel: ModelOption | null
  at: number
}

export interface ProviderStatus {
  mode: AssistantMode
  provider: string
  state: ConnectionStateName
  connected: boolean
  serverUrl: string | null
  source: string | null
  message: string
  hasPassword: boolean
  configuredUrl: string | null
  defaultModel: ModelOption | null
  probed: string[]
  /** Backend that answered: the OpenCode app's local service, a manual SDK server, or the mock provider. */
  backend?: 'service' | 'server' | 'mock'
  version?: string | null
}

export interface AiContext {
  recipe?: unknown
  selectedLayerId?: string
}

export interface GenerateRecipeRequest {
  mode: 'create' | 'modify' | 'variation'
  prompt: string
  catalog: unknown
  context?: AiContext
  model?: ModelRequest
  requestId?: string
  signal?: AbortSignal
}

export interface GenerateRecipeResponse {
  mode: 'create' | 'modify' | 'variation'
  result: unknown
  provider: string
  model: ModelOption | null
  simulated: boolean
}

export interface ExplainRequest {
  mode: 'explain' | 'directions'
  prompt?: string
  catalog: unknown
  context?: AiContext
  model?: ModelRequest
  requestId?: string
  signal?: AbortSignal
}

export interface ExplainResponse {
  text: string
  provider: string
  model: ModelOption | null
  simulated: boolean
}

export class BridgeError extends Error {
  status: number
  constructor(message: string, status = 500) {
    super(message)
    this.name = 'BridgeError'
    this.status = status
  }
}

interface ConnectionResult {
  state: ConnectionStateName
  client: OpencodeClient | null
  url: string | null
  source: string | null
  message: string
  models: ModelOption[]
  defaultModel: ModelOption | null
  probed: string[]
  hasPassword: boolean
}

const PROBE_TIMEOUT_MS = 2600
const REQUEST_TIMEOUT_MS = Number(process.env.OPENCODE_TIMEOUT_MS ?? 75_000)
const FALLBACK_TOOLS_OFF = [
  'bash',
  'edit',
  'write',
  'read',
  'glob',
  'grep',
  'list',
  'patch',
  'webfetch',
  'websearch',
  'todowrite',
  'todoread',
  'task',
  'question',
  'skill',
  'lsp',
  'apply_patch',
]

function sandboxDir(): string {
  const dir = path.join(os.tmpdir(), 'lumadisplay-opencode-sandbox')
  try {
    mkdirSync(dir, { recursive: true })
  } catch {
    // Fall back to OS temp if the specific sandbox folder cannot be created.
    return os.tmpdir()
  }
  return dir
}

function withTimeout<T>(promise: Promise<T>, ms: number, message = 'Request timed out'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms)
    promise.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

function describeError(error: unknown): string {
  if (!error) return ''
  if (typeof error === 'string') return error
  if (typeof error === 'object') {
    const e = error as Record<string, unknown>
    const data = e.data as Record<string, unknown> | undefined
    if (data && typeof data.message === 'string') return data.message
    if (typeof e.message === 'string') return e.message
    if (typeof e.name === 'string') return e.name
  }
  return ''
}

function statusOf(res: unknown): number {
  const r = res as { response?: { status?: number } } | null
  return r?.response?.status ?? 0
}

function isUnauthorized(res: unknown): boolean {
  return statusOf(res) === 401 || statusOf(res) === 403
}

function networkReason(error: unknown): 'refused' | 'timeout' | 'other' {
  const e = error as { message?: string; cause?: { code?: string }; code?: string } | undefined
  const code = e?.cause?.code ?? e?.code ?? ''
  const msg = e?.message ?? ''
  if (code === 'ECONNREFUSED' || /ECONNREFUSED/i.test(msg)) return 'refused'
  if (code === 'ETIMEDOUT' || /timeout|timed out|aborted/i.test(msg)) return 'timeout'
  return 'other'
}

function toolOverrides(): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const name of FALLBACK_TOOLS_OFF) out[name] = false
  return out
}

export class OpenCodeAssistantService {
  readonly mode: AssistantMode
  private config: StoredBridgeConfig = {}
  private cachedStatus: ProviderStatus | null = null
  private cachedAt = 0
  private modelsCache: { models: ModelOption[]; defaultModel: ModelOption | null } = { models: [], defaultModel: null }
  private active = new Map<string, { controller: AbortController; client: OpencodeClient; sessionId: string; cancelled: boolean; timedOut: boolean }>()
  private activeService = new Map<string, { controller: AbortController; cancelled: boolean; timedOut: boolean }>()
  private serviceState: ServiceSnapshot | null = null

  constructor() {
    const envMode = (process.env.LUMADISPLAY_AI_MODE ?? '').trim().toLowerCase()
    this.mode = envMode === 'mock' ? 'mock' : 'opencode'
    if (process.env.OPENCODE_SERVER_URL) {
      // Optional hint only; the URL is still verified through the SDK before use.
      this.cachedAt = 0
    }
  }

  getConfigSummary(): { configuredUrl: string | null; hasPassword: boolean; envUrl: boolean; envPassword: boolean; mode: AssistantMode } {
    return {
      configuredUrl: this.config.serverUrl ?? null,
      hasPassword: !!this.config.password,
      envUrl: !!process.env.OPENCODE_SERVER_URL,
      envPassword: !!process.env.OPENCODE_SERVER_PASSWORD,
      mode: this.mode,
    }
  }

  setConfig(input: { serverUrl?: string | null; password?: string | null }): { configuredUrl: string | null; hasPassword: boolean } {
    if (input.serverUrl !== undefined) {
      const trimmed = (input.serverUrl ?? '').trim()
      if (trimmed) {
        try {
          const u = new URL(trimmed)
          if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('bad protocol')
          this.config.serverUrl = `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}`
        } catch {
          throw new BridgeError('Server URL must be a valid http(s) URL, e.g. http://127.0.0.1:4096', 400)
        }
      } else {
        delete this.config.serverUrl
      }
    }
    if (input.password !== undefined) {
      const pw = (input.password ?? '').trim()
      if (pw) this.config.password = pw
      else delete this.config.password
    }
    this.cachedStatus = null
    this.cachedAt = 0
    return { configuredUrl: this.config.serverUrl ?? null, hasPassword: !!this.config.password }
  }

  // ------------------------------------------------------------------ discovery / status
  private mockConnection(): ConnectionResult {
    return {
      state: 'mock',
      client: null,
      url: null,
      source: 'mock',
      message: 'Mock provider active (development only). Responses are simulated locally — not produced by a real model.',
      models: [{ providerID: 'mock', modelID: 'mock-creative', label: 'Mock Creative (development)', providerName: 'Mock' }],
      defaultModel: { providerID: 'mock', modelID: 'mock-creative', label: 'Mock Creative (development)', providerName: 'Mock' },
      probed: [],
      hasPassword: false,
    }
  }

  private async probeCandidate(candidate: ServerCandidate): Promise<
    | { kind: 'ok'; client: OpencodeClient }
    | { kind: 'needs-password' }
    | { kind: 'failed'; reason: 'refused' | 'timeout' | 'other'; detail: string }
  > {
    const password = passwordForCandidate(candidate.url, this.config)
    const attempt = async (pw: string | undefined) => {
      const headers: Record<string, string> = {}
      if (pw) headers.Authorization = basicAuthHeader(pw)
      const client = createOpencodeClient({ baseUrl: candidate.url, headers })
      try {
        const res = await withTimeout(client.config.get(), PROBE_TIMEOUT_MS, 'Probe timed out')
        if (res.data) return { kind: 'ok' as const, client }
        if (isUnauthorized(res)) return { kind: 'unauthorized' as const, detail: describeError(res.error) }
        return { kind: 'failed' as const, reason: 'other' as const, detail: describeError(res.error) || `HTTP ${statusOf(res) || 'error'}` }
      } catch (err) {
        return { kind: 'failed' as const, reason: networkReason(err), detail: describeError(err) }
      }
    }
    const first = await attempt(password)
    if (first.kind === 'ok') return { kind: 'ok', client: first.client }
    if (first.kind === 'unauthorized') return { kind: 'needs-password' }
    return { kind: 'failed', reason: first.reason, detail: first.detail }
  }

  private async fetchModels(client: OpencodeClient): Promise<{ models: ModelOption[]; defaultModel: ModelOption | null }> {
    try {
      const res = await withTimeout(client.config.providers(), 5000, 'Model list timed out')
      const data = res.data as
        | { providers?: { id: string; name?: string; models?: Record<string, { id?: string; name?: string }> }[]; default?: Record<string, string> }
        | undefined
      if (!data) return { models: [], defaultModel: null }
      const models: ModelOption[] = []
      for (const provider of data.providers ?? []) {
        const providerName = provider.name ?? provider.id
        for (const key of Object.keys(provider.models ?? {})) {
          const m = provider.models?.[key]
          if (!m) continue
          models.push({
            providerID: provider.id,
            modelID: m.id ?? key,
            label: `${providerName} · ${m.name ?? m.id ?? key}`,
            providerName,
          })
        }
      }
      let defaultModel: ModelOption | null = null
      for (const [providerID, modelID] of Object.entries(data.default ?? {})) {
        const exact = models.find((m) => m.providerID === providerID && m.modelID === modelID)
        if (exact) {
          defaultModel = exact
          break
        }
        const anyProvider = models.find((m) => m.providerID === providerID)
        if (anyProvider) {
          defaultModel = { providerID, modelID, label: `${anyProvider.providerName} · ${modelID}`, providerName: anyProvider.providerName }
          break
        }
      }
      if (!defaultModel && models.length > 0) defaultModel = models[0]
      return { models, defaultModel }
    } catch {
      return { models: [], defaultModel: null }
    }
  }

  private async connect(force = false): Promise<ConnectionResult> {
    if (this.mode === 'mock') return this.mockConnection()
    const hasPassword = !!this.config.password || !!process.env.OPENCODE_SERVER_PASSWORD
    const candidates = discoverServerCandidates(this.config.serverUrl)
    const probed = candidates.map((c) => c.url)

    let needsPassword: { url: string; source: string } | null = null
    let refused = false
    let timedOut = false
    let otherError = ''

    for (const cand of candidates) {
      const res = await this.probeCandidate(cand)
      if (res.kind === 'ok') {
        const { models, defaultModel } = await this.fetchModels(res.client)
        this.modelsCache = { models, defaultModel }
        const result: ConnectionResult = {
          state: 'connected',
          client: res.client,
          url: cand.url,
          source: cand.source,
          message: `Connected to OpenCode at ${cand.url} (via ${cand.source}).`,
          models,
          defaultModel,
          probed,
          hasPassword,
        }
        return result
      }
      if (res.kind === 'needs-password') {
        if (!needsPassword) needsPassword = { url: cand.url, source: cand.source }
        continue
      }
      if (res.reason === 'refused') refused = true
      if (res.reason === 'timeout') timedOut = true
      if (res.reason === 'other' && res.detail) otherError = res.detail
    }

    if (needsPassword) {
      const detail = hasPassword
        ? `The OpenCode server at ${needsPassword.url} rejected the configured password. Check OPENCODE_SERVER_PASSWORD (or the password saved in AI settings).`
        : `An OpenCode server at ${needsPassword.url} requires a password. Enter the server password in AI settings below (it is kept only in the local bridge). If you started it with OPENCODE_SERVER_PASSWORD, use the same value here.`
      return {
        state: 'needs-password',
        client: null,
        url: null,
        source: null,
        message: detail,
        models: [],
        defaultModel: null,
        probed,
        hasPassword,
      }
    }

    const state: ConnectionStateName = timedOut && !refused ? 'unreachable' : 'not-running'
    const hint = this.config.serverUrl
      ? `Tried ${probed.join(', ')}.`
      : 'No local OpenCode server answered.'
    return {
      state,
      client: null,
      url: null,
      source: null,
      message: `${hint} Start one in a terminal with \`opencode serve\` (default http://127.0.0.1:4096), or set OPENCODE_SERVER_URL / enter a server URL in AI settings, then press Test connection.${
        otherError ? ` Last error: ${otherError}` : ''
      }`,
      models: [],
      defaultModel: null,
      probed,
      hasPassword,
    }
  }

  private toStatus(conn: ConnectionResult): ProviderStatus {
    return {
      mode: this.mode,
      provider: this.mode === 'mock' ? 'mock' : 'opencode',
      state: conn.state,
      connected: conn.state === 'connected' || conn.state === 'mock',
      serverUrl: conn.url,
      source: conn.source,
      message: conn.message,
      hasPassword: conn.hasPassword,
      configuredUrl: this.config.serverUrl ?? null,
      defaultModel: conn.defaultModel,
      probed: conn.probed,
      backend: this.mode === 'mock' ? 'mock' : 'server',
      version: null,
    }
  }

  // ------------------------------------------------------------------ local OpenCode app service (@opencode/client)

  /**
   * Try the OpenCode desktop app's background service (via Service.discover).
   * Returns null when no local service is registered/reachable.
   */
  private async getServiceConnection(force = false): Promise<ServiceSnapshot | null> {
    if (process.env.LUMADISPLAY_DISABLE_LOCAL_SERVICE === '1') return null
    const now = Date.now()
    if (!force && this.serviceState && now - this.serviceState.at < 1800) return this.serviceState
    const conn = await discoverLocalService()
    if (!conn) {
      this.serviceState = null
      return null
    }
    try {
      const info = await conn.client.server.info({ signal: AbortSignal.timeout(3000) })
      let rawModels: RawServiceModel[] = []
      try {
        const list = await conn.client.model.list({ types: ['chat'] }, { signal: AbortSignal.timeout(8000) })
        const data = (list as { data?: unknown } | null)?.data
        if (Array.isArray(data)) rawModels = data as RawServiceModel[]
      } catch {
        rawModels = []
      }
      let rawDefault: RawServiceModel | null = null
      try {
        const def = await conn.client.model.default(undefined, { signal: AbortSignal.timeout(8000) })
        const data = (def as { data?: unknown } | null)?.data
        if (data && typeof data === 'object') rawDefault = data as RawServiceModel
      } catch {
        rawDefault = null
      }
      const mapped = mapServiceModels(rawModels, rawDefault)
      this.serviceState = {
        conn,
        version: typeof info?.version === 'string' ? info.version : null,
        models: mapped.models,
        defaultModel: mapped.defaultModel,
        at: now,
      }
      return this.serviceState
    } catch {
      this.serviceState = null
      return null
    }
  }

  private serviceStatus(snap: ServiceSnapshot): ProviderStatus {
    return {
      mode: this.mode,
      provider: 'opencode',
      state: 'connected',
      connected: true,
      serverUrl: snap.conn.url,
      source: 'service:opencode-app',
      message: `Connected to your local OpenCode app${snap.version ? ` (v${snap.version})` : ''}.`,
      hasPassword: false,
      configuredUrl: this.config.serverUrl ?? null,
      defaultModel: snap.defaultModel,
      probed: [],
      backend: 'service',
      version: snap.version,
    }
  }

  async getStatus(force = false): Promise<ProviderStatus> {
    if (this.mode === 'mock') return this.toStatus(this.mockConnection())
    const now = Date.now()
    if (!force && this.cachedStatus && now - this.cachedAt < 1800) return this.cachedStatus

    // If the user explicitly configured a server URL, honour it first and only fall back to the
    // OpenCode app's local service when that server is unreachable. Otherwise prefer the simple
    // zero-configuration path: the OpenCode app's local service, then a manual `opencode serve`.
    const explicitServer = !!(process.env.OPENCODE_SERVER_URL || this.config.serverUrl)
    let status: ProviderStatus
    if (explicitServer) {
      const conn = await this.connect(force)
      if (conn.state === 'connected') {
        status = this.toStatus(conn)
      } else {
        const svc = await this.getServiceConnection(true)
        status = svc ? this.serviceStatus(svc) : this.toStatus(conn)
      }
    } else {
      const svc = await this.getServiceConnection(true)
      if (svc) {
        status = this.serviceStatus(svc)
      } else {
        const conn = await this.connect(force)
        status = this.toStatus(conn)
        if (status.state === 'not-running') {
          status = {
            ...status,
            message: `${OPENCODE_NOT_RUNNING} You can also start a local server with \`opencode serve\` (default http://127.0.0.1:4096).`,
          }
        }
      }
    }
    this.cachedStatus = status
    this.cachedAt = Date.now()
    return status
  }

  async listModels(): Promise<{ models: ModelOption[]; defaultModel: ModelOption | null; status: ProviderStatus }> {
    if (this.mode === 'mock') {
      const mockConn = this.mockConnection()
      return { models: mockConn.models, defaultModel: mockConn.defaultModel, status: this.toStatus(mockConn) }
    }
    const status = await this.getStatus(true)
    if (status.connected && status.backend === 'service' && this.serviceState) {
      return { models: this.serviceState.models, defaultModel: this.serviceState.defaultModel, status }
    }
    const conn = await this.connect(false)
    const serverStatus = this.toStatus(conn)
    this.cachedStatus = serverStatus
    this.cachedAt = Date.now()
    return { models: conn.models, defaultModel: conn.defaultModel, status: serverStatus }
  }

  // ------------------------------------------------------------------ generation
  private parseContextRecipe(raw: unknown): ModifyContextRecipe | undefined {
    if (!raw || typeof raw !== 'object') return undefined
    const rec = raw as Record<string, unknown>
    if (!Array.isArray(rec.layers)) return undefined
    const layers: ModifyContextRecipe['layers'] = []
    for (const l of rec.layers) {
      if (!l || typeof l !== 'object') continue
      const lr = l as Record<string, unknown>
      if (typeof lr.id !== 'string' || typeof lr.type !== 'string' || typeof lr.presetId !== 'string') continue
      const params: Record<string, unknown> = {}
      if (lr.params && typeof lr.params === 'object') {
        for (const [k, v] of Object.entries(lr.params as Record<string, unknown>)) {
          if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') params[k] = v
          else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) params[k] = v
        }
      }
      layers.push({
        id: lr.id,
        type: lr.type,
        presetId: lr.presetId,
        params,
        lockedParams: Array.isArray(lr.lockedParams) ? lr.lockedParams.filter((x): x is string => typeof x === 'string') : [],
        seed: typeof lr.seed === 'number' ? lr.seed : undefined,
      })
    }
    if (layers.length === 0) return undefined
    return { title: typeof rec.title === 'string' ? rec.title : undefined, layers }
  }

  private validateEnvelope(
    mode: 'create' | 'modify' | 'variation',
    raw: unknown,
    catalog: Catalog,
    context: AiContext | undefined,
  ): { ok: true; result: unknown } | { ok: false; error: string } {
    if (mode === 'create') {
      const res = validateCreateEnvelope(raw, catalog)
      return res.ok ? { ok: true, result: res.value } : res
    }
    if (mode === 'variation') {
      const res = validateVariationEnvelope(raw, catalog)
      return res.ok ? { ok: true, result: res.value } : res
    }
    const recipe = this.parseContextRecipe(context?.recipe)
    const res = validateModifyEnvelope(raw, catalog, recipe)
    return res.ok ? { ok: true, result: res.value } : res
  }

  private resolveModel(client: OpencodeClient, requested?: { providerID: string; modelID: string }): ModelOption | null {
    if (requested && typeof requested.providerID === 'string' && typeof requested.modelID === 'string' && requested.providerID && requested.modelID) {
      const known = this.modelsCache.models.find((m) => m.providerID === requested.providerID && m.modelID === requested.modelID)
      return known ?? { providerID: requested.providerID, modelID: requested.modelID, label: `${requested.providerID} · ${requested.modelID}`, providerName: requested.providerID }
    }
    return this.modelsCache.defaultModel ?? this.modelsCache.models[0] ?? null
  }

  private async runSessionPrompt(
    client: OpencodeClient,
    sessionId: string,
    system: string,
    model: { providerID: string; modelID: string },
    text: string,
    requestId: string,
  ): Promise<string> {
    const controller = new AbortController()
    const active = { controller, client, sessionId, cancelled: false, timedOut: false }
    this.active.set(requestId, active)
    const timer = setTimeout(() => {
      active.timedOut = true
      controller.abort()
    }, REQUEST_TIMEOUT_MS)

    const sandbox = sandboxDir()
    const bodyBase = {
      model,
      system,
      parts: [{ type: 'text' as const, text }],
    }
    const call = async (withTools: boolean) => {
      const body = withTools ? { ...bodyBase, tools: toolOverrides() } : bodyBase
      return await client.session.prompt({
        path: { id: sessionId },
        query: { directory: sandbox },
        body,
        signal: controller.signal,
      })
    }

    try {
      let res: Awaited<ReturnType<typeof call>>
      try {
        res = await call(true)
      } catch (err) {
        if (active.timedOut || active.cancelled || controller.signal.aborted) throw err
        // Some server versions may reject the tools override; retry without it
        // (the system prompt still forbids tool use and the session is sandboxed).
        res = await call(false)
      }
      if (!res.data) {
        const s = statusOf(res)
        if (s === 400 || s === 422) {
          // Fallback if the tools map was rejected by the server.
          const retry = await call(false)
          if (retry.data) return this.extractReply(retry.data)
          throw new BridgeError(`OpenCode rejected the request: ${describeError(retry.error) || `HTTP ${statusOf(retry)}`}`, 502)
        }
        if (isUnauthorized(res)) throw new BridgeError('OpenCode rejected the credentials. Check the server password.', 401)
        throw new BridgeError(`OpenCode request failed: ${describeError(res.error) || `HTTP ${s || 'error'}`}`, 502)
      }
      return this.extractReply(res.data)
    } catch (err) {
      if (err instanceof BridgeError) throw err
      if (active.timedOut) throw new BridgeError(`The OpenCode request timed out after ${Math.round(REQUEST_TIMEOUT_MS / 1000)}s. Try a shorter prompt or a faster model.`, 504)
      if (active.cancelled) throw new BridgeError('Generation cancelled.', 499)
      if (controller.signal.aborted) throw new BridgeError('Generation cancelled.', 499)
      throw new BridgeError(`Could not reach OpenCode: ${describeError(err) || 'unknown error'}`, 502)
    } finally {
      clearTimeout(timer)
      this.active.delete(requestId)
    }
  }

  private extractReply(data: unknown): string {
    const d = data as {
      info?: { error?: unknown }
      parts?: { type?: string; text?: string }[]
    }
    if (d.info?.error) {
      const msg = describeError(d.info.error) || 'the model returned an error'
      throw new BridgeError(`The model could not complete the request: ${msg}`, 502)
    }
    const parts = Array.isArray(d.parts) ? d.parts : []
    const text = parts
      .filter((p) => p && p.type === 'text' && typeof p.text === 'string')
      .map((p) => p.text as string)
      .join('\n')
      .trim()
    if (!text) throw new BridgeError('The model returned no text content.', 502)
    return text
  }

  private async withSession<T>(input: { model?: { providerID: string; modelID: string }; requestId?: string; signal?: AbortSignal }, fn: (client: OpencodeClient, sessionId: string, requestId: string, model: ModelOption) => Promise<T>): Promise<{ value: T; model: ModelOption }> {
    const conn = await this.connect(false)
    if (!conn.client || conn.state !== 'connected') throw new BridgeError(conn.message, 503)
    const client = conn.client
    this.modelsCache = { models: conn.models, defaultModel: conn.defaultModel }
    const model = this.resolveModel(client, input.model)
    if (!model) {
      throw new BridgeError(
        'The connected OpenCode server has no available models. Configure a provider/model in OpenCode (for example run `opencode auth login`) and try again.',
        503,
      )
    }
    const requestId = input.requestId || randomUUID()
    // Clean up the request id from the client if the caller aborts.
    const onAbort = () => this.cancel(requestId)
    input.signal?.addEventListener('abort', onAbort, { once: true })
    let sessionId = ''
    try {
      let session: Awaited<ReturnType<typeof client.session.create>>
      try {
        session = await client.session.create({ body: { title: 'lumadisplay Studio' }, query: { directory: sandboxDir() } })
      } catch (err) {
        throw new BridgeError(`Could not create an OpenCode session: ${describeError(err) || 'connection failed'}`, 502)
      }
      if (!session.data) throw new BridgeError(`Could not create an OpenCode session: ${describeError(session.error) || `HTTP ${statusOf(session)}`}`, 502)
      sessionId = session.data.id
      const value = await fn(client, sessionId, requestId, model)
      return { value, model }
    } finally {
      input.signal?.removeEventListener('abort', onAbort)
      if (sessionId) {
        void client.session.delete({ path: { id: sessionId }, query: { directory: sandboxDir() } }).catch(() => undefined)
      }
    }
  }

  // ------------------------------------------------------------------ local OpenCode app generation

  private buildSystemPrompt(catalog: Catalog): string {
    return `${AI_SYSTEM_PROMPT}\n\nCATALOG:\n${catalogSummary(catalog)}`
  }

  private resolveServiceModel(snap: ServiceSnapshot, requested?: ModelRequest): (ModelOption & { variant?: string }) | null {
    if (
      requested &&
      typeof requested.providerID === 'string' &&
      typeof requested.modelID === 'string' &&
      requested.providerID &&
      requested.modelID
    ) {
      const known = snap.models.find((m) => m.providerID === requested.providerID && m.modelID === requested.modelID)
      const base: ModelOption = known ?? {
        providerID: requested.providerID,
        modelID: requested.modelID,
        label: requested.modelID,
        providerName: serviceProviderLabel(requested.providerID),
      }
      const variant =
        typeof requested.variant === 'string' && requested.variant.trim() && requested.variant !== 'default'
          ? requested.variant.trim()
          : undefined
      return variant ? { ...base, variant } : base
    }
    const def = snap.defaultModel ?? snap.models[0] ?? null
    return def ? { ...def } : null
  }

  private stripVariant(model: ModelOption & { variant?: string }): ModelOption {
    const { variant: _variant, ...rest } = model
    return rest
  }

  /**
   * Decide which backend should serve this request: the OpenCode app's local service
   * (simple zero-config path) or a manual/local `opencode serve` instance (SDK path).
   */
  private async resolveBackend(): Promise<{ service: ServiceSnapshot | null; server: ConnectionResult | null }> {
    const explicitServer = !!(process.env.OPENCODE_SERVER_URL || this.config.serverUrl)
    if (explicitServer) {
      const server = await this.connect(false)
      if (server.state === 'connected') return { service: null, server }
      const service = await this.getServiceConnection(true)
      return { service, server: service ? null : server }
    }
    const service = await this.getServiceConnection(false)
    if (service) return { service, server: null }
    const server = await this.connect(false)
    return { service: null, server }
  }

  /** One-shot stateless generation through the local OpenCode service (no session, no tools). */
  private async callServiceText(
    snap: ServiceSnapshot,
    promptText: string,
    model: ModelOption & { variant?: string },
    requestId: string,
    externalSignal?: AbortSignal,
  ): Promise<string> {
    const controller = new AbortController()
    const active = { controller, cancelled: false, timedOut: false }
    this.activeService.set(requestId, active)
    const onExternalAbort = () => {
      active.cancelled = true
      try {
        controller.abort()
      } catch {
        // ignore
      }
    }
    if (externalSignal) {
      if (externalSignal.aborted) onExternalAbort()
      else externalSignal.addEventListener('abort', onExternalAbort, { once: true })
    }
    const timer = setTimeout(() => {
      active.timedOut = true
      try {
        controller.abort()
      } catch {
        // ignore
      }
    }, REQUEST_TIMEOUT_MS)
    try {
      const ref: { providerID: string; id: string; variant?: string } = { providerID: model.providerID, id: model.modelID }
      if (model.variant && model.variant !== 'default') ref.variant = model.variant
      const res = await snap.conn.client.experimental.generate.text(
        { prompt: promptText, model: ref },
        { signal: controller.signal },
      )
      const text = String((res as { text?: unknown } | null)?.text ?? '').trim()
      if (!text) throw new BridgeError('The model returned no text content.', 502)
      return text
    } catch (err) {
      if (err instanceof BridgeError) throw err
      if (active.timedOut) {
        throw new BridgeError(
          `The OpenCode request timed out after ${Math.round(REQUEST_TIMEOUT_MS / 1000)}s. Try a shorter prompt or a faster model.`,
          504,
        )
      }
      if (active.cancelled || controller.signal.aborted) throw new BridgeError('Generation cancelled.', 499)
      throw new BridgeError(friendlyOpenCodeError(err), 502)
    } finally {
      clearTimeout(timer)
      externalSignal?.removeEventListener('abort', onExternalAbort)
      this.activeService.delete(requestId)
    }
  }

  private async generateViaService(
    snap: ServiceSnapshot,
    input: GenerateRecipeRequest,
    catalog: Catalog,
    prompt: string,
    context: AiContext,
  ): Promise<GenerateRecipeResponse> {
    const chosen = this.resolveServiceModel(snap, input.model)
    if (!chosen) {
      throw new BridgeError(
        'The local OpenCode app reported no chat models. Make sure you are signed in to OpenCode and a model is enabled, then try again.',
        503,
      )
    }
    const ctxRecipe = this.parseContextRecipe(context.recipe)
    const userPrompt =
      input.mode === 'variation'
        ? variationPrompt(prompt, catalog, ctxRecipe)
        : input.mode === 'create'
          ? createPrompt(prompt, catalog, false)
          : modifyPrompt(prompt, catalog, ctxRecipe, context.selectedLayerId)
    const basePrompt = `${this.buildSystemPrompt(catalog)}\n\n${userPrompt}`
    const requestId = input.requestId || randomUUID()
    let lastError = ''
    let previousReply = ''
    for (let attempt = 0; attempt < 2; attempt++) {
      // generate.text is stateless, so a repair attempt repeats the original prompt + the rejected reply.
      const text = await this.callServiceText(
        snap,
        attempt === 0
          ? basePrompt
          : `${basePrompt}\n\n---\nYour previous reply could not be used: ${lastError}\nPrevious reply (truncated):\n${previousReply.slice(0, 1500)}\nReply again with ONLY the corrected JSON object in the requested shape. Do not add commentary.`,
        chosen,
        requestId,
        input.signal,
      )
      previousReply = text
      const json = extractJsonObject(text)
      if (!json.ok) {
        lastError = json.error
        continue
      }
      const validated = this.validateEnvelope(input.mode, json.value, catalog, context)
      if (validated.ok) {
        return { mode: input.mode, result: validated.result, provider: 'opencode', model: this.stripVariant(chosen), simulated: false }
      }
      lastError = validated.error
    }
    throw new BridgeError(
      input.mode === 'variation'
        ? `The model returned invalid variations: ${lastError}`
        : `The model returned an invalid ${input.mode === 'modify' ? 'modification' : 'recipe'}: ${lastError}`,
      422,
    )
  }

  private async explainViaService(
    snap: ServiceSnapshot,
    input: ExplainRequest,
    catalog: Catalog,
    prompt: string,
    context: AiContext,
  ): Promise<ExplainResponse> {
    const chosen = this.resolveServiceModel(snap, input.model)
    if (!chosen) {
      throw new BridgeError(
        'The local OpenCode app reported no chat models. Make sure you are signed in to OpenCode and a model is enabled, then try again.',
        503,
      )
    }
    const system = `${this.buildSystemPrompt(catalog)}\n\nFor this request respond in concise plain text only (no JSON, no code).`
    const userPrompt = explainPrompt(input.mode, prompt, this.parseContextRecipe(context.recipe))
    const text = await this.callServiceText(snap, `${system}\n\n${userPrompt}`, chosen, input.requestId || randomUUID(), input.signal)
    return { text, provider: 'opencode', model: this.stripVariant(chosen), simulated: false }
  }

  cancel(requestId: string): boolean {
    const serviceEntry = this.activeService.get(requestId)
    if (serviceEntry) {
      serviceEntry.cancelled = true
      try {
        serviceEntry.controller.abort()
      } catch {
        // ignore
      }
      return true
    }
    const entry = this.active.get(requestId)
    if (!entry) return false
    entry.cancelled = true
    try {
      entry.controller.abort()
    } catch {
      // ignore
    }
    void entry.client.session.abort({ path: { id: entry.sessionId } }).catch(() => undefined)
    return true
  }

  async generateRecipe(input: GenerateRecipeRequest): Promise<GenerateRecipeResponse> {
    const catalog = validateCatalog(input.catalog)
    if (!catalog) throw new BridgeError('Invalid preset catalog.', 400)
    if (!input.prompt || typeof input.prompt !== 'string' || !input.prompt.trim()) throw new BridgeError('Please enter a prompt.', 400)
    if (input.mode !== 'create' && input.mode !== 'modify' && input.mode !== 'variation') throw new BridgeError('Unknown generation mode.', 400)
    const prompt = input.prompt.trim().slice(0, 2000)
    const context = input.context ?? {}

    if (this.mode === 'mock') {
      const raw =
        input.mode === 'create'
          ? mockCreateRecipe(prompt, catalog)
          : input.mode === 'modify'
            ? mockModifyRecipe(prompt, catalog, this.parseContextRecipe(context.recipe), context.selectedLayerId)
            : mockVariations(prompt, catalog, this.parseContextRecipe(context.recipe))
      const validated = this.validateEnvelope(input.mode, raw, catalog, context)
      if (!validated.ok) throw new BridgeError(`Mock provider produced invalid data: ${validated.error}`, 500)
      const mockModel = { providerID: 'mock', modelID: 'mock-creative', label: 'Mock Creative (development)', providerName: 'Mock' }
      return { mode: input.mode, result: validated.result, provider: 'mock', model: mockModel, simulated: true }
    }

    if (input.mode === 'modify' && !this.parseContextRecipe(context.recipe)) {
      throw new BridgeError('Modify requests require the current composition context.', 400)
    }

    const backend = await this.resolveBackend()
    if (backend.service) {
      return await this.generateViaService(backend.service, input, catalog, prompt, context)
    }
    if (!backend.server || !backend.server.client || backend.server.state !== 'connected') {
      throw new BridgeError(backend.server?.message ?? OPENCODE_NOT_RUNNING, 503)
    }

    if (input.mode === 'variation') {
      const basePrompt = variationPrompt(prompt, catalog, this.parseContextRecipe(context.recipe))
      const { value, model } = await this.withSession(input, async (client, sessionId, requestId, mdl) => {
        const system = `${AI_SYSTEM_PROMPT}\n\nCATALOG:\n${catalogSummary(catalog)}`
        let lastError = ''
        for (let attempt = 0; attempt < 2; attempt++) {
          const text = await this.runSessionPrompt(
            client,
            sessionId,
            system,
            mdl,
            attempt === 0 ? basePrompt : `Your previous reply was rejected: ${lastError}\nReply again with ONLY the corrected JSON object { "recipes": [...] } (exactly 4 recipes).`,
            requestId,
          )
          const json = extractJsonObject(text)
          if (!json.ok) {
            lastError = json.error
            continue
          }
          const validated = validateVariationEnvelope(json.value, catalog)
          if (validated.ok) return validated.value
          lastError = validated.error
        }
        throw new BridgeError(`The model returned invalid variations: ${lastError}`, 422)
      })
      return { mode: input.mode, result: value, provider: 'opencode', model, simulated: false }
    }

    const userPrompt =
      input.mode === 'create'
        ? createPrompt(prompt, catalog, false)
        : modifyPrompt(prompt, catalog, this.parseContextRecipe(context.recipe), context.selectedLayerId)

    const { value, model } = await this.withSession(input, async (client, sessionId, requestId, mdl) => {
      const system = `${AI_SYSTEM_PROMPT}\n\nCATALOG:\n${catalogSummary(catalog)}`
      let lastError = ''
      for (let attempt = 0; attempt < 2; attempt++) {
        const text = await this.runSessionPrompt(
          client,
          sessionId,
          system,
          mdl,
          attempt === 0
            ? userPrompt
            : `Your previous reply was rejected: ${lastError}\nReply again with ONLY the corrected JSON object in the requested shape. Do not add commentary.`,
          requestId,
        )
        const json = extractJsonObject(text)
        if (!json.ok) {
          lastError = json.error
          continue
        }
        const validated = this.validateEnvelope(input.mode, json.value, catalog, context)
        if (validated.ok) return validated.result
        lastError = validated.error
      }
      throw new BridgeError(`The model returned an invalid ${input.mode === 'modify' ? 'modification' : 'recipe'}: ${lastError}`, 422)
    })
    return { mode: input.mode, result: value, provider: 'opencode', model, simulated: false }
  }

  async explainComposition(input: ExplainRequest): Promise<ExplainResponse> {
    const catalog = validateCatalog(input.catalog)
    if (!catalog) throw new BridgeError('Invalid preset catalog.', 400)
    if (input.mode !== 'explain' && input.mode !== 'directions') throw new BridgeError('Unknown assistant mode.', 400)
    const prompt = (input.prompt ?? '').trim().slice(0, 1500)
    const context = input.context ?? {}
    if (this.mode === 'mock') {
      return {
        text: mockExplain(input.mode, prompt, this.parseContextRecipe(context.recipe)),
        provider: 'mock',
        model: { providerID: 'mock', modelID: 'mock-creative', label: 'Mock Creative (development)', providerName: 'Mock' },
        simulated: true,
      }
    }
    const backend = await this.resolveBackend()
    if (backend.service) {
      return await this.explainViaService(backend.service, input, catalog, prompt, context)
    }
    if (!backend.server || !backend.server.client || backend.server.state !== 'connected') {
      throw new BridgeError(backend.server?.message ?? OPENCODE_NOT_RUNNING, 503)
    }
    const userPrompt = explainPrompt(input.mode, prompt, this.parseContextRecipe(context.recipe))
    const { value, model } = await this.withSession(input, async (client, sessionId, requestId, mdl) => {
      const system = `${AI_SYSTEM_PROMPT}\n\nCATALOG:\n${catalogSummary(catalog)}\n\nFor this request respond in concise plain text only (no JSON, no code).`
      return await this.runSessionPrompt(client, sessionId, system, mdl, userPrompt, requestId)
    })
    return { text: value, provider: 'opencode', model, simulated: false }
  }
}
