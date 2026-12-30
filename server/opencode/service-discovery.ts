// Local OpenCode server discovery.
// We never assume a fixed port blindly: a candidate is only accepted after it
// answers as an OpenCode server (GET /config through the official SDK client).
//
// Candidate order:
//   1. OPENCODE_SERVER_URL environment variable (explicit)
//   2. Server URL configured from the lumadisplay AI settings panel (bridge memory only)
//   3. The well-known local default `http://127.0.0.1:4096` used by `opencode serve`
//      — probed, never trusted without a verified response.

export interface ServerCandidate {
  url: string
  source: string
}

export interface StoredBridgeConfig {
  serverUrl?: string
  password?: string
}

export const DEFAULT_OPENCODE_URL = 'http://127.0.0.1:4096'

export function normalizeServerUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim())
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    const path = u.pathname.replace(/\/+$/, '')
    return `${u.protocol}//${u.host}${path}`
  } catch {
    return null
  }
}

export function discoverServerCandidates(configuredUrl?: string): ServerCandidate[] {
  const out: ServerCandidate[] = []
  const seen = new Set<string>()
  const add = (raw: string | undefined, source: string) => {
    if (!raw) return
    const url = normalizeServerUrl(raw)
    if (url && !seen.has(url)) {
      seen.add(url)
      out.push({ url, source })
    }
  }
  add(process.env.OPENCODE_SERVER_URL, 'env:OPENCODE_SERVER_URL')
  add(configuredUrl, 'configured')
  add(DEFAULT_OPENCODE_URL, 'probe:opencode-default')
  return out
}

/** Resolve the password to use for a candidate URL without ever exposing it to clients. */
export function passwordForCandidate(url: string, config: StoredBridgeConfig): string | undefined {
  const envUrl = process.env.OPENCODE_SERVER_URL ? normalizeServerUrl(process.env.OPENCODE_SERVER_URL) : null
  const envPassword = process.env.OPENCODE_SERVER_PASSWORD
  if (envPassword && (!envUrl || envUrl === url)) return envPassword
  if (config.password) {
    if (!config.serverUrl) return config.password
    if (normalizeServerUrl(config.serverUrl) === url) return config.password
  }
  return undefined
}

export function basicAuthHeader(password: string): string {
  return `Basic ${Buffer.from(`opencode:${password}`, 'utf8').toString('base64')}`
}
