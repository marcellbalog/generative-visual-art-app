import type {
  AiConfigSummary,
  AiExplainResponse,
  AiRecipeResponse,
  ModelOption,
  ProviderStatus,
} from './types'

export class AiApiError extends Error {
  status: number
  constructor(message: string, status = 0) {
    super(message)
    this.name = 'AiApiError'
    this.status = status
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    })
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw new AiApiError('Request cancelled.', 499)
    throw new AiApiError(
      'The local AI bridge is not reachable. Start the app with `npm run dev` (web + bridge) or run `npm run dev:server`, then try again.',
      0,
    )
  }
  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `The bridge returned HTTP ${res.status}.`
    throw new AiApiError(msg, res.status)
  }
  return data as T
}

export const aiApi = {
  status: (force = false) => request<ProviderStatus>(`/api/ai/status${force ? '?force=1' : ''}`),
  test: () => request<ProviderStatus>('/api/ai/test', { method: 'POST', body: '{}' }),
  models: () => request<{ models: ModelOption[]; defaultModel: ModelOption | null; status: ProviderStatus }>('/api/ai/models'),
  config: () => request<AiConfigSummary>('/api/ai/config'),
  saveConfig: (body: { serverUrl?: string | null; password?: string | null }) =>
    request<AiConfigSummary>('/api/ai/config', { method: 'POST', body: JSON.stringify(body) }),
  recipe: (body: unknown, signal?: AbortSignal) =>
    request<AiRecipeResponse>('/api/ai/recipe', { method: 'POST', body: JSON.stringify(body), signal }),
  explain: (body: unknown, signal?: AbortSignal) =>
    request<AiExplainResponse>('/api/ai/explain', { method: 'POST', body: JSON.stringify(body), signal }),
  cancel: (requestId: string) =>
    request<{ cancelled: boolean }>('/api/ai/cancel', { method: 'POST', body: JSON.stringify({ requestId }) }).catch(() => ({ cancelled: false })),
}
