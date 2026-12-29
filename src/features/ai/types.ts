export interface ModelOption {
  providerID: string
  modelID: string
  label: string
  providerName: string
  tags?: string[]
  variants?: string[]
  defaultVariant?: string
  status?: string
}

export type ConnectionStateName = 'connected' | 'needs-password' | 'not-running' | 'unreachable' | 'mock' | 'error'

export interface ProviderStatus {
  mode: 'opencode' | 'mock'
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
  backend?: 'service' | 'server' | 'mock'
  version?: string | null
}

export interface AiConfigSummary {
  configuredUrl: string | null
  hasPassword: boolean
  envUrl: boolean
  envPassword: boolean
  mode: 'opencode' | 'mock'
}

export interface NormalizedAiLayer {
  type: string
  presetId: string
  name?: string
  enabled?: boolean
  opacity?: number
  blendMode?: string
  seed?: number
  params: Record<string, unknown>
}

export interface AiCreateEnvelope {
  title: string
  description: string
  layers: NormalizedAiLayer[]
  note?: string
}

export interface AiModifyEnvelope {
  title?: string
  description?: string
  layerId: string
  patch: {
    presetId?: string
    params?: Record<string, unknown>
    seed?: number
    opacity?: number
    blendMode?: string
    name?: string
    title?: string
    description?: string
  }
  note?: string
}

export interface AiRecipeResponse {
  mode: 'create' | 'modify' | 'variation'
  result: unknown
  provider: string
  model: ModelOption | null
  simulated: boolean
}

export interface AiExplainResponse {
  text: string
  provider: string
  model: ModelOption | null
  simulated: boolean
}
