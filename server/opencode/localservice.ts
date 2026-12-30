// Simple local OpenCode integration through the official @opencode/client package.
//
// This is the same approach used by small local apps: discover the OpenCode
// background service that the OpenCode desktop app already runs (via
// Service.discover(), which reads the local service registration file and
// verifies GET /api/info), list chat models, and call the stateless one-shot
// text generation endpoint. No sessions, no tools, no chat history, and no
// manual URL/password needed when the OpenCode app is running and signed in.
//
// The legacy `opencode serve` + @opencode-ai/sdk path stays available as a
// fallback in provider.ts for manual/local-server setups.

import { OpenCode } from '@opencode/client'
import { Service } from '@opencode/client/service'

export type LocalServiceClient = ReturnType<typeof OpenCode.make>

export interface LocalServiceConnection {
  url: string
  client: LocalServiceClient
}

export const OPENCODE_NOT_RUNNING =
  "OpenCode isn't reachable. Open the OpenCode app on this computer and sign in, then try again."

/** Minimal shape of a model entry returned by the local service (kept structural for tests). */
export interface RawServiceModel {
  id: string
  name?: string
  providerID: string
  enabled?: boolean
  status?: string
  type?: string
  variants?: Array<{ id?: string } | string>
  cost?: Array<{ input?: number; output?: number }>
  experimental?: { defaultVariant?: string } | null
}

export interface MappedModel {
  providerID: string
  modelID: string
  label: string
  providerName: string
  tags: string[]
  variants: string[]
  defaultVariant: string
  status?: string
}

/**
 * Translate OpenCode service/model errors into plain guidance.
 * The first three mappings cover the most common OpenCode model issues
 * (API-credit model picked instead of an OpenCode Go subscription model,
 * free-model daily limits, and training-opt-in privacy settings).
 */
export function friendlyOpenCodeError(err: unknown): string {
  const msg = String((err as { message?: unknown } | null)?.message ?? err ?? 'Unknown error')

  if (/billed from your balance, not your Go subscription|from OpenCode API/i.test(msg)) {
    return 'That model is billed to OpenCode API credits, not an OpenCode Go subscription (your API balance is empty). Pick a model from the \u201cOpenCode Go (subscription)\u201d group in the Model dropdown, or add balance at opencode.ai/console.'
  }
  if (/Free usage limit reached/i.test(msg)) {
    return 'That free model has hit its usage limit for now. Pick a model from the \u201cOpenCode Go (subscription)\u201d group in the Model dropdown.'
  }
  if (/trains on request data|Allow paid endpoints that train/i.test(msg)) {
    return 'That model needs \u201cAllow paid endpoints that train on request data\u201d enabled in your OpenCode privacy settings. Pick a different model, or enable it at opencode.ai/console.'
  }
  if (/fetch failed|ECONNREFUSED|ECONNRESET|ENOTFOUND|socket|network|terminated|other side closed/i.test(msg)) {
    return OPENCODE_NOT_RUNNING
  }
  return msg
}

export function serviceProviderLabel(providerID: string): string {
  if (providerID === 'opencode-go') return 'OpenCode Go (subscription)'
  if (providerID === 'opencode') return 'OpenCode API (credits / free \u2014 not Go)'
  return providerID
}

export function isFreeServiceModel(model: RawServiceModel): boolean {
  return (
    Array.isArray(model.cost) &&
    model.cost.length > 0 &&
    model.cost.every((c) => (c?.input ?? 0) === 0 && (c?.output ?? 0) === 0)
  )
}

export function serviceModelTags(model: RawServiceModel): string[] {
  const tags: string[] = []
  if (model.status === 'beta') tags.push('beta')
  if (model.status === 'alpha') tags.push('alpha')
  if (isFreeServiceModel(model)) tags.push('free')
  if (model.providerID === 'opencode' && !isFreeServiceModel(model)) tags.push('API credits')
  return tags
}

function toMappedModel(m: RawServiceModel): MappedModel {
  const variants = (Array.isArray(m.variants) ? m.variants : [])
    .map((v) => (typeof v === 'string' ? v : v?.id))
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
  return {
    providerID: m.providerID,
    modelID: m.id,
    label: (m.name ?? '').trim() || m.id,
    providerName: serviceProviderLabel(m.providerID),
    tags: serviceModelTags(m),
    variants,
    defaultVariant: typeof m.experimental?.defaultVariant === 'string' ? m.experimental.defaultVariant : '',
    status: m.status,
  }
}

/**
 * Map the service model catalogue to our ModelOption list.
 * Filters disabled, deprecated and non-chat models like the OpenCode GUI does.
 */
export function mapServiceModels(
  rawModels: RawServiceModel[] | null | undefined,
  rawDefaultModel: RawServiceModel | null | undefined,
): { models: MappedModel[]; defaultModel: MappedModel | null } {
  const list = Array.isArray(rawModels) ? rawModels : []
  const usable = list.filter(
    (m) =>
      m &&
      typeof m.id === 'string' &&
      m.id.length > 0 &&
      typeof m.providerID === 'string' &&
      m.providerID.length > 0 &&
      m.enabled !== false &&
      m.status !== 'deprecated' &&
      m.type !== 'embedding',
  )
  const models = usable.map(toMappedModel)

  let defaultModel: MappedModel | null = null
  if (rawDefaultModel && typeof rawDefaultModel.id === 'string' && typeof rawDefaultModel.providerID === 'string') {
    const wantedProvider = rawDefaultModel.providerID
    const wantedId = rawDefaultModel.id
    defaultModel = models.find((m) => m.providerID === wantedProvider && m.modelID === wantedId) ?? null
    if (!defaultModel) {
      // The default model may not be part of the chat list (e.g. a fresh catalogue);
      // include it if the raw catalogue describes it and it is not deprecated/disabled.
      const raw = list.find((m) => m && m.providerID === wantedProvider && m.id === wantedId) ?? rawDefaultModel
      if (raw.enabled !== false && raw.status !== 'deprecated') {
        const built = toMappedModel({
          ...raw,
          providerID: wantedProvider,
          id: wantedId,
          name: raw.name || rawDefaultModel.name,
        })
        models.push(built)
        defaultModel = built
      }
    }
  }
  if (!defaultModel) {
    defaultModel = models.find((m) => m.status === 'active') ?? models[0] ?? null
  }
  return { models, defaultModel }
}

/**
 * Discover the OpenCode background service used by the OpenCode desktop app.
 * `LUMADISPLAY_OPENCODE_SERVICE_FILE` can point at an alternate service
 * registration file (used by tests / portable setups).
 */
export async function discoverLocalService(): Promise<LocalServiceConnection | null> {
  try {
    const file = process.env.LUMADISPLAY_OPENCODE_SERVICE_FILE?.trim()
    const endpoint = await Service.discover(file ? { file } : undefined)
    if (!endpoint) return null
    const headers = Service.headers(endpoint)
    const client = OpenCode.make({ baseUrl: endpoint.url, headers })
    return { url: endpoint.url, client }
  } catch {
    return null
  }
}
