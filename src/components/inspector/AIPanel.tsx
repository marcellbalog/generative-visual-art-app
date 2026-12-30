import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  CloudOff,
  Info,
  Loader2,
  MessageSquareText,
  Plug,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { useAppStore, selectSelectedLayer } from '../../state/store'
import { useAiStore, type AiDraft, type AiMode } from '../../features/ai/aiStore'
import { getPreset } from '../../effects/registry'
import type { ModelOption, ProviderStatus } from '../../features/ai/types'

const MODES: { mode: AiMode; label: string; short: string }[] = [
  { mode: 'create', label: 'Create', short: 'Create' },
  { mode: 'modify', label: 'Modify layer', short: 'Modify' },
  { mode: 'variation', label: 'Suggest variations', short: 'Variations' },
  { mode: 'explain', label: 'Explain', short: 'Explain' },
  { mode: 'directions', label: 'Creative direction', short: 'Directions' },
]

const MODE_PLACEHOLDERS: Record<AiMode, string> = {
  create: 'Slow aurora-like ribbons, mostly teal and violet, with a quiet dark centre…',
  modify: 'Make the motion slower and more delicate, but keep the current palette…',
  variation: 'Four more organic directions with different symmetry and density…',
  explain: 'Which layers create the glow, and how does the flow field work?',
  directions: 'Suggest three directions that feel more cinematic without making it brighter.',
}

const MODE_EXAMPLES: Record<AiMode, string> = {
  create: 'A slow aurora of luminous ribbons, mostly teal and violet, with a quiet dark centre',
  modify: 'Slower, calmer motion — keep the palette',
  variation: 'More organic, with different symmetry and density',
  explain: 'Explain which layers create the glow and how the motion works',
  directions: 'Three directions that feel more cinematic without getting brighter',
}

const GENERATE_LABEL: Record<AiMode, string> = {
  create: 'Generate draft',
  modify: 'Generate draft edit',
  variation: 'Generate 4 variations',
  explain: 'Explain composition',
  directions: 'Suggest directions',
}

function statusPresentation(ai: ReturnType<typeof useAiStore.getState>) {
  if (!ai.bridgeReachable && ai.bridgeError) {
    return { tone: 'error', title: 'Local AI bridge offline', detail: ai.bridgeError }
  }
  const s: ProviderStatus | null = ai.status
  if (!s) return { tone: 'muted', title: ai.statusLoading ? 'Checking connection…' : 'Not checked yet', detail: '' }
  switch (s.state) {
    case 'mock':
      return { tone: 'amber', title: 'Mock provider (development only)', detail: s.message }
    case 'connected':
      if (s.backend === 'service' || (s.source ?? '').startsWith('service')) {
        return {
          tone: 'green',
          title: 'OpenCode connected',
          detail: `Local OpenCode app${s.version ? ` v${s.version}` : ''}${s.defaultModel ? ` · default model ${s.defaultModel.label}` : ''}`,
        }
      }
      return {
        tone: 'green',
        title: 'OpenCode connected',
        detail: `${s.serverUrl}${s.defaultModel ? ` · default model ${s.defaultModel.label}` : ''}`,
      }
    case 'needs-password':
      return { tone: 'amber', title: 'OpenCode needs a password', detail: s.message }
    case 'not-running':
    case 'unreachable':
      return { tone: 'muted', title: 'OpenCode not connected', detail: s.message }
    default:
      return { tone: 'error', title: 'OpenCode connection error', detail: s.message }
  }
}

function groupModels(models: ModelOption[]): { providerName: string; models: ModelOption[] }[] {
  const map = new Map<string, ModelOption[]>()
  for (const m of models) {
    const key = m.providerName || m.providerID
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(m)
  }
  return Array.from(map.entries()).map(([providerName, list]) => ({
    providerName,
    models: [...list].sort((a, b) => String(a.label).localeCompare(String(b.label))),
  }))
}

function modelOptionText(m: ModelOption): string {
  return `${m.label}${m.tags && m.tags.length > 0 ? ` · ${m.tags.join(', ')}` : ''}`
}

function ConnectionCard() {
  const ai = useAiStore()
  const info = statusPresentation(ai)
  const s = ai.status
  const connected = !!s?.connected
  const isMock = s?.mode === 'mock'
  const isService = !!s && (s.backend === 'service' || (s.source ?? '').startsWith('service'))
  const [manualProvider, setManualProvider] = useState('')
  const [manualModel, setManualModel] = useState('')

  const selectedModel = ai.models.find((m) => `${m.providerID}|${m.modelID}` === ai.selectedModel) ?? null
  const variants = selectedModel?.variants ?? []
  const groups = groupModels(ai.models)

  return (
    <section className="ai-status-card" data-testid="ai-status-card">
      <div className="ai-status-head">
        <span className={`status-dot status-${info.tone}`} />
        <div className="ai-status-titles">
          <div className="ai-status-title" data-testid="ai-status-title">
            {info.title}
          </div>
          {info.detail ? (
            <div className="ai-status-detail" data-testid="ai-status-detail">
              {info.detail}
            </div>
          ) : null}
        </div>
        <button
          className="icon-btn icon-btn-sm"
          onClick={() => void ai.checkStatus(true)}
          disabled={ai.statusLoading}
          title="Refresh connection status"
          aria-label="Refresh connection status"
        >
          <RefreshCw size={13} className={ai.statusLoading ? 'spin' : ''} />
        </button>
      </div>

      {!ai.bridgeReachable && ai.bridgeError ? (
        <div className="ai-inline-help">
          <p>The AI bridge is a small local Node process that talks to OpenCode so browser code never sees credentials.</p>
          <pre className="code-block">npm run dev</pre>
          <p className="muted">
            or start only the bridge with <code>npm run dev:server</code>. The rest of the studio works without it.
          </p>
        </div>
      ) : null}

      {!connected && !isMock && ai.bridgeReachable && s ? (
        <div className="ai-inline-help">
          <p className="ai-help-title">Connect OpenCode</p>
          <ol className="ai-steps">
            <li>
              <strong>Recommended:</strong> open the <strong>OpenCode app</strong> on this computer and sign in. lumadisplay
              discovers its local service automatically and borrows your models and account.
            </li>
            <li>
              Press <strong>Test connection</strong> (or the refresh icon above).
            </li>
            <li>
              Manual alternative: run <code>opencode serve</code> in a terminal and, if it uses a password, enter its URL
              and password under <em>Connection &amp; model</em>.
            </li>
          </ol>
          <p className="muted">
            All presets, editing, variations, layers, saves and exports work without AI. Nothing is sent anywhere until
            you press Generate.
          </p>
        </div>
      ) : null}

      <button
        className="ai-disclosure"
        onClick={() => ai.setField({ connectionOpen: !ai.connectionOpen })}
        aria-expanded={ai.connectionOpen}
        data-testid="ai-connection-toggle"
      >
        {ai.connectionOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <Plug size={13} /> Connection &amp; model
        <span className="ai-disclosure-spacer" />
        {ai.selectedModel && connected ? <span className="ai-model-pill">{selectedModel ? modelOptionText(selectedModel) : ai.selectedModel}</span> : null}
      </button>

      {ai.connectionOpen ? (
        <div className="ai-connection-body">
          {isService && connected ? (
            <div className="ai-service-note" data-testid="ai-service-note">
              <Check size={13} />
              <span>
                Using the OpenCode app&apos;s local service — no URL or password needed. Requests are one-shot generations
                (no sessions, no tools, no chat history).
              </span>
            </div>
          ) : null}

          <label className="field-label" htmlFor="ai-model-select">
            Model
          </label>
          <div className="ai-model-row">
            <select
              id="ai-model-select"
              className="select-input"
              value={ai.models.some((m) => `${m.providerID}|${m.modelID}` === ai.selectedModel) ? ai.selectedModel : ''}
              onChange={(e) => ai.setModel(e.target.value)}
              disabled={!connected || ai.models.length === 0}
              data-testid="ai-model-select"
            >
              {ai.models.length === 0 ? <option value="">{connected ? 'No models reported' : 'Connect to list models'}</option> : null}
              {groups.map((g) => (
                <optgroup key={g.providerName} label={g.providerName}>
                  {g.models.map((m) => (
                    <option key={`${m.providerID}|${m.modelID}`} value={`${m.providerID}|${m.modelID}`}>
                      {modelOptionText(m)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button
              className="icon-btn icon-btn-sm"
              onClick={() => void ai.loadModels()}
              disabled={!connected}
              title="Refresh model list"
              aria-label="Refresh model list"
            >
              <RefreshCw size={13} />
            </button>
          </div>
          {variants.length > 0 ? (
            <>
              <label className="field-label" htmlFor="ai-variant-select">
                Effort / variant
              </label>
              <select
                id="ai-variant-select"
                className="select-input ai-variant-select"
                value={variants.includes(ai.selectedVariant) ? ai.selectedVariant : ''}
                onChange={(e) => ai.setVariant(e.target.value)}
                data-testid="ai-variant-select"
              >
                <option value="">Default</option>
                {variants.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </>
          ) : null}
          {connected && ai.models.length === 0 && !isMock ? (
            <div className="ai-manual-model">
              <p className="field-hint">The service reported no models. Enter a provider and model ID manually (from your OpenCode configuration):</p>
              <div className="ai-manual-row">
                <input className="text-input" placeholder="providerID" value={manualProvider} onChange={(e) => setManualProvider(e.target.value)} aria-label="Manual provider ID" />
                <input className="text-input" placeholder="modelID" value={manualModel} onChange={(e) => setManualModel(e.target.value)} aria-label="Manual model ID" />
                <button
                  className="btn btn-sm btn-secondary"
                  disabled={!manualProvider.trim() || !manualModel.trim()}
                  onClick={() => ai.setModel(`${manualProvider.trim()}|${manualModel.trim()}`)}
                >
                  Use
                </button>
              </div>
            </div>
          ) : null}
          {connected && !isMock ? (
            <p className="field-hint">
              {isService
                ? 'Models come from your OpenCode app, grouped by provider. If a model fails with a billing or usage message, pick one from “OpenCode Go (subscription)”.'
                : 'Model inventory comes from the connected OpenCode server.'}
            </p>
          ) : null}

          <div className="ai-connection-divider" />

          <label className="field-label" htmlFor="ai-server-url">
            Manual server URL <span className="muted">{isService ? '(optional — not needed while the OpenCode app is connected)' : '(optional)'}</span>
          </label>
          <input
            id="ai-server-url"
            className="text-input"
            placeholder="e.g. http://127.0.0.1:4096 — leave blank to auto-discover"
            value={ai.serverUrlInput}
            onChange={(e) => ai.setField({ serverUrlInput: e.target.value })}
            disabled={isMock}
            spellCheck={false}
            data-testid="ai-server-url"
          />
          <label className="field-label" htmlFor="ai-server-password">
            Server password {s?.hasPassword ? <span className="pill-ok">saved in bridge</span> : <span className="muted">(only for password-protected servers)</span>}
          </label>
          <input
            id="ai-server-password"
            className="text-input"
            type="password"
            autoComplete="off"
            placeholder={s?.hasPassword ? '•••••••• saved — leave blank to keep' : 'OPENCODE_SERVER_PASSWORD value'}
            value={ai.passwordInput}
            onChange={(e) => ai.setField({ passwordInput: e.target.value })}
            disabled={isMock}
            data-testid="ai-server-password"
          />
          <p className="field-hint">
            The URL and password apply to a manually started <code>opencode serve</code> instance and are held only in the
            local bridge&apos;s memory. They are never stored in projects, browser storage, or returned to the browser.
          </p>
          <div className="ai-connection-actions">
            <button
              className="btn btn-sm btn-secondary"
              onClick={() => void ai.saveConnection()}
              disabled={ai.configSaving || ai.statusLoading || isMock}
              data-testid="ai-save-connection"
            >
              {ai.configSaving ? <Loader2 size={13} className="spin" /> : null} Save &amp; test
            </button>
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => void ai.testConnection()}
              disabled={ai.statusLoading}
              data-testid="ai-test-connection"
            >
              Test connection
            </button>
            {s?.hasPassword && !isMock ? (
              <button className="btn btn-sm btn-ghost" onClick={() => void ai.saveConnection({ clearPassword: true })} disabled={ai.configSaving}>
                Clear password
              </button>
            ) : null}
          </div>
          {ai.testMessage ? (
            <div className={`inline-alert inline-alert-${ai.testMessage.kind}`} role="status" data-testid="ai-test-message">
              {ai.testMessage.kind === 'success' ? <Check size={14} /> : ai.testMessage.kind === 'error' ? <AlertCircle size={14} /> : <Info size={14} />}
              <span>{ai.testMessage.text}</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function LayerSummary({ draft }: { draft: AiDraft }) {
  const recipe = draft.recipe
  if (!recipe) return null
  return (
    <div className="draft-section">
      <div className="draft-section-title">{draft.mode === 'modify' ? 'Edited layer' : `Layers (${recipe.layers.length})`}</div>
      <div className="draft-layers">
        {recipe.layers.map((l) => {
          const preset = getPreset(l.presetId)
          return (
            <div className="draft-layer" key={l.id}>
              <span className="draft-layer-name">{l.name}</span>
              <span className="draft-layer-meta">
                {preset?.name ?? l.presetId} · {l.blendMode} {Math.round(l.opacity * 100)}%
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function DraftCard() {
  const ai = useAiStore()
  const draft = ai.draft
  if (!draft) return null
  const selectedIdx = draft.selectedVariation ?? 0
  return (
    <section className="ai-draft" data-testid="ai-draft">
      <div className="ai-draft-head">
        <span className="ai-draft-badge">
          <Sparkles size={12} /> Draft preview
        </span>
        <span className="ai-draft-provider" title={draft.simulated ? 'Simulated response from the development mock provider' : 'Generated by your connected OpenCode model'}>
          {draft.simulated ? 'Mock · simulated' : `OpenCode${draft.modelLabel ? ` · ${draft.modelLabel}` : ''}`}
        </span>
      </div>
      <h3 className="ai-draft-title">{draft.title}</h3>
      {draft.description ? <p className="ai-draft-desc">{draft.description}</p> : null}

      {draft.kind === 'recipe' ? (
        <>
          {draft.changes && draft.changes.length > 0 ? (
            <div className="draft-section">
              <div className="draft-section-title">Changes vs current</div>
              <ul className="draft-changes">
                {draft.changes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <LayerSummary draft={draft} />
        </>
      ) : (
        <div className="draft-variations" role="radiogroup" aria-label="AI variation drafts">
          {(draft.variations ?? []).map((v, i) => {
            const thumb = draft.variationThumbnails?.[i]
            return (
              <button
                key={i}
                role="radio"
                aria-checked={i === selectedIdx}
                className={`draft-variation ${i === selectedIdx ? 'is-selected' : ''}`}
                onClick={() => ai.selectVariation(i)}
                data-variation-index={i}
              >
                <div className="draft-variation-thumb">
                  {thumb ? <img src={thumb} alt={`AI variation ${i + 1}`} draggable={false} /> : <span className="shimmer" />}
                </div>
                <div className="draft-variation-meta">
                  <span>Variation {i + 1}</span>
                  {i === selectedIdx ? <Check size={12} /> : null}
                </div>
                <div className="draft-variation-title">{v.title}</div>
              </button>
            )
          })}
        </div>
      )}

      <div className="ai-draft-actions">
        <button className="btn btn-primary btn-sm" onClick={() => ai.applyDraft()} data-testid="ai-apply">
          <Check size={13} /> {draft.kind === 'variations' ? `Apply variation ${selectedIdx + 1}` : 'Apply draft'}
        </button>
        <button className="btn btn-secondary btn-sm" onClick={() => void ai.retry()} disabled={ai.loading || !ai.lastRequest} data-testid="ai-retry">
          <RefreshCw size={13} /> Try again
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => ai.discardDraft()} data-testid="ai-discard">
          <X size={13} /> Discard
        </button>
      </div>
      <p className="ai-draft-foot">Previewing on the canvas. Nothing changes in your project until you press Apply.</p>
    </section>
  )
}

function MessageLog() {
  const messages = useAiStore((s) => s.messages)
  const dismiss = useAiStore((s) => s.dismissMessages)
  if (messages.length === 0) return null
  return (
    <section className="ai-messages" data-testid="ai-messages">
      <div className="ai-messages-head">
        <span>
          <MessageSquareText size={13} /> Conversation
        </span>
        <button className="text-btn" onClick={dismiss}>
          Clear
        </button>
      </div>
      {messages.map((m) => (
        <div key={m.id} className={`ai-msg ai-msg-${m.role}`}>
          <div className="ai-msg-role">
            {m.role === 'user' ? 'You' : m.simulated ? 'Assistant · Mock (simulated)' : 'Assistant · OpenCode'}
          </div>
          <div className="ai-msg-text">{m.text}</div>
        </div>
      ))}
    </section>
  )
}

export function AIPanel() {
  const ai = useAiStore()
  const selectedLayer = useAppStore(selectSelectedLayer)
  const promptRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (ai.status === null && !ai.statusLoading && ai.bridgeReachable) void ai.checkStatus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const isTextMode = ai.mode === 'explain' || ai.mode === 'directions'
  const connected = !!ai.status?.connected
  const needsPrompt = ai.mode === 'create' || ai.mode === 'modify'

  return (
    <div className="ai-panel" data-testid="ai-panel">
      <ConnectionCard />

      <section className="ai-compose">
        <div className="ai-mode-grid" role="tablist" aria-label="Assistant mode">
          {MODES.map((m) => (
            <button
              key={m.mode}
              role="tab"
              aria-selected={ai.mode === m.mode}
              className={`ai-mode-btn ${ai.mode === m.mode ? 'is-active' : ''}`}
              onClick={() => ai.setMode(m.mode)}
              data-ai-mode={m.mode}
              title={m.label}
            >
              {m.short}
            </button>
          ))}
        </div>

        {ai.mode === 'modify' && selectedLayer ? (
          <div className="ai-context-chip">
            <span className="ai-context-dot" />
            Editing <strong>{selectedLayer.name}</strong>
            {selectedLayer.lockedParams.length > 0 ? ` · ${selectedLayer.lockedParams.length} locked control${selectedLayer.lockedParams.length === 1 ? '' : 's'} preserved` : ' · other layers stay untouched'}
          </div>
        ) : null}

        <label className="sr-only" htmlFor="ai-prompt">
          Prompt
        </label>
        <textarea
          id="ai-prompt"
          ref={promptRef}
          className="ai-textarea"
          rows={3}
          value={ai.prompt}
          placeholder={MODE_PLACEHOLDERS[ai.mode]}
          onChange={(e) => ai.setField({ prompt: e.target.value })}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !ai.loading) {
              e.preventDefault()
              void ai.submit()
            }
          }}
          data-testid="ai-prompt"
        />
        <div className="ai-example-row">
          <span className="ai-example-label">Try:</span>
          <button
            className="ai-example"
            onClick={() => ai.setField({ prompt: MODE_EXAMPLES[ai.mode] })}
            title="Use this example prompt"
            data-testid="ai-example"
          >
            {MODE_EXAMPLES[ai.mode]}
          </button>
        </div>

        {ai.loading ? (
          <div className="ai-loading-row">
            <div className="ai-loading-text">
              <Loader2 size={14} className="spin" />
              <span>{connected ? 'Waiting for the model to reply…' : 'Contacting the local bridge…'}</span>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => void ai.cancel()} data-testid="ai-cancel">
              Cancel
            </button>
          </div>
        ) : (
          <button
            className="btn btn-primary ai-generate-btn"
            onClick={() => void ai.submit()}
            disabled={needsPrompt && !ai.prompt.trim()}
            title={needsPrompt && !ai.prompt.trim() ? 'Enter a prompt first' : 'Ctrl/Cmd + Enter'}
            data-testid="ai-generate"
          >
            <Send size={14} /> {GENERATE_LABEL[ai.mode]}
          </button>
        )}

        {ai.error ? (
          <div className="inline-alert inline-alert-error ai-error" role="alert" data-testid="ai-error">
            <AlertCircle size={15} />
            <div className="ai-error-body">
              <span>{ai.error}</span>
              <div className="ai-error-actions">
                {ai.lastRequest ? (
                  <button className="text-btn accent" onClick={() => void ai.retry()} data-testid="ai-error-retry">
                    Try again
                  </button>
                ) : null}
                <button className="text-btn" onClick={() => useAiStore.setState({ error: null })}>
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <DraftCard />
      <MessageLog />

      {!connected && ai.bridgeReachable && ai.status && ai.status.mode !== 'mock' ? (
        <div className="ai-offline-note">
          <CloudOff size={14} />
          <span>AI is offline. The studio remains fully usable — presets, editing, layers, saves and exports need no connection.</span>
        </div>
      ) : null}

      <p className="ai-privacy">
        <ShieldCheck size={13} />
        <span>
          Privacy: when you press Generate, your prompt and the relevant recipe context (layer settings, no files or
          personal data) are sent through the local bridge to your OpenCode app/service (or the OpenCode provider you
          configured). Nothing is sent otherwise. API keys and server passwords never reach the browser.
        </span>
      </p>
    </div>
  )
}
