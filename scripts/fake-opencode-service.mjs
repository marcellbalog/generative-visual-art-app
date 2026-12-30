// Protocol-compatible fake of the OpenCode desktop app's local background service.
// Used only to verify lumadisplay's `@opencode/client` integration without a real
// OpenCode installation. It writes a registration file (the same JSON shape the
// OpenCode app writes to ~/.local/state/opencode/service.json) and serves the
// handful of endpoints the client uses:
//   GET  /api/info                         (health probe used by Service.discover)
//   GET  /api/model?types=chat             (ModelListOutput)
//   GET  /api/model/default                (ModelDefaultOutput)
//   POST /api/experimental/generate/text   (stateless one-shot generation)
//
// Env:
//   FAKE_SERVICE_PORT=4097
//   FAKE_SERVICE_REGISTRATION_FILE=e2e-artifacts/fake-service/opencode/service.json
//   FAKE_SERVICE_FLAKY=1     first JSON-mode reply per prompt is invalid (tests repair retry)
//   FAKE_SERVICE_PASSWORD=service-secret

import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const port = Number(process.env.FAKE_SERVICE_PORT ?? 4097)
const version = '2.7.0'
const password = process.env.FAKE_SERVICE_PASSWORD ?? 'service-secret'
const flaky = process.env.FAKE_SERVICE_FLAKY === '1'
const registrationFile = path.resolve(
  process.env.FAKE_SERVICE_REGISTRATION_FILE ?? 'e2e-artifacts/fake-service/opencode/service.json',
)
const baseUrl = `http://127.0.0.1:${port}`

const PARAM_BY_PRESET = {
  chromaticCurrent: ['scale', 1.05],
  liquidSilk: ['gloss', 1.05],
  nebulaBloom: ['stars', 0.75],
  auroraVeil: ['wave', 1.1],
  tidalInterference: ['sharpness', 1.05],
  kaleidoBloom: ['petals', 0.8],
  topographicReverie: ['lineWidth', 0.7],
  particleConstellation: ['twinkle', 0.7],
  organicCells: ['glow', 1.1],
}
const TYPE_BY_PRESET = {
  chromaticCurrent: 'proceduralField',
  liquidSilk: 'proceduralField',
  nebulaBloom: 'proceduralField',
  auroraVeil: 'proceduralField',
  tidalInterference: 'wavePattern',
  kaleidoBloom: 'wavePattern',
  topographicReverie: 'wavePattern',
  particleConstellation: 'particleField',
  organicCells: 'organicPattern',
}

const goModel = {
  id: 'fake-go',
  modelID: 'fake-go',
  providerID: 'opencode-go',
  name: 'Fake Go Model',
  type: 'chat',
  status: 'active',
  enabled: true,
  variants: [{ id: 'low' }, { id: 'high' }],
  cost: [{ input: 1, output: 2 }],
}
const freeModel = {
  id: 'fake-free',
  modelID: 'fake-free',
  providerID: 'opencode',
  name: 'Fake Free Model',
  type: 'chat',
  status: 'beta',
  enabled: true,
  variants: [],
  cost: [{ input: 0, output: 0 }],
}
const creditsModel = {
  id: 'fake-credits',
  modelID: 'fake-credits',
  providerID: 'opencode',
  name: 'Fake Credits Model',
  type: 'chat',
  status: 'active',
  enabled: true,
  variants: [],
  cost: [{ input: 3, output: 6 }],
}
const deprecatedModel = {
  id: 'fake-old',
  modelID: 'fake-old',
  providerID: 'opencode-go',
  name: 'Fake Old Model',
  type: 'chat',
  status: 'deprecated',
  enabled: true,
  variants: [],
  cost: [{ input: 1, output: 1 }],
}
const disabledModel = {
  id: 'fake-disabled',
  modelID: 'fake-disabled',
  providerID: 'opencode-go',
  name: 'Fake Disabled Model',
  type: 'chat',
  status: 'active',
  enabled: false,
  variants: [],
  cost: [{ input: 1, output: 1 }],
}
const MODELS = [goModel, freeModel, creditsModel, deprecatedModel, disabledModel]
const LOCATION = { directory: os.tmpdir() }

let generateCalls = []

function send(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) })
  res.end(text)
}

function authorized(req) {
  const expected = 'Basic ' + Buffer.from(`opencode:${password}`).toString('base64')
  return req.headers.authorization === expected
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = ''
    req.on('data', (c) => (data += c))
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {})
      } catch {
        resolve({})
      }
    })
  })
}

function extractContext(prompt) {
  const patterns = [
    /Current composition context:\s*(\{[\s\S]*?\})\s*\n\nUser request:/,
    /Current composition:\s*(\{[\s\S]*?\})\s*\n\nRequest:/,
  ]
  for (const re of patterns) {
    const m = re.exec(prompt)
    if (!m) continue
    try {
      return JSON.parse(m[1])
    } catch {
      // try next
    }
  }
  return null
}

function selectedLayer(prompt) {
  const ctx = extractContext(prompt)
  if (!ctx || !Array.isArray(ctx.layers) || ctx.layers.length === 0) return null
  const sel = ctx.layers.find((l) => l.isSelected) ?? ctx.layers.find((l) => l.id === ctx.selectedLayerId) ?? ctx.layers[0]
  return { ctx, layer: sel }
}

function classify(prompt) {
  if (/For this request respond in concise plain text only/.test(prompt)) {
    return /three specific, actionable creative directions/i.test(prompt) ? 'directions' : 'explain'
  }
  if (/JSON shape:\s*\{\s*"recipes"/.test(prompt)) return 'variation'
  if (/Modify ONLY the selected layer/.test(prompt)) return 'modify'
  if (/Create a new composition for this request/.test(prompt)) return 'create'
  return 'unknown'
}

function validJsonReply(kind, prompt) {
  if (kind === 'variation') {
    const info = selectedLayer(prompt)
    const preset = info?.layer?.presetId && TYPE_BY_PRESET[info.layer.presetId] ? info.layer.presetId : 'chromaticCurrent'
    const locked = new Set(info?.layer?.lockedParams ?? [])
    const palettes = ['violet-tide', 'caustic-ice', 'theatre-plum', 'midnight-gold']
    const recipes = [0, 1, 2, 3].map((i) => {
      const params = {}
      if (!locked.has('paletteId') && !locked.has('palette')) params.paletteId = palettes[(i + 1) % palettes.length]
      return {
        title: `Fake Service Variation ${i + 1}`,
        description: `Variation ${i + 1} from the fake OpenCode service.`,
        layers: [
          {
            type: TYPE_BY_PRESET[preset],
            presetId: preset,
            name: `Fake Service ${i + 1}`,
            enabled: true,
            opacity: 1,
            blendMode: 'normal',
            seed: 41000 + i * 777,
            params,
          },
        ],
      }
    })
    return JSON.stringify({ recipes })
  }
  if (kind === 'modify') {
    const info = selectedLayer(prompt)
    if (!info) return JSON.stringify({ layerId: '', patch: {}, note: 'No layer in context.' })
    const locked = new Set(info.layer.lockedParams ?? [])
    const entry = PARAM_BY_PRESET[info.layer.presetId] ?? ['glow', 1.05]
    const params = {}
    if (!locked.has(entry[0])) params[entry[0]] = entry[1]
    const patch = { params }
    if (!locked.has('seed')) patch.seed = 4242
    return JSON.stringify({
      layerId: info.layer.id,
      patch,
      note: `Fake OpenCode service tuned ${Object.keys(params).join(', ') || 'nothing'} on the selected layer.`,
    })
  }
  if (kind === 'create') {
    return JSON.stringify({
      title: 'Fake Service Silk',
      description: 'Cool glossy folds produced by the fake OpenCode desktop service.',
      layers: [
        {
          type: 'proceduralField',
          presetId: 'liquidSilk',
          name: 'Liquid Silk',
          enabled: true,
          opacity: 1,
          blendMode: 'normal',
          seed: 13579,
          params: { scale: 1.05, distortion: 0.6, gloss: 1.1, chroma: 0.7, paletteId: 'glacier-silk' },
        },
      ],
    })
  }
  return ''
}

function fakeReply(kind, prompt) {
  if (kind === 'directions') {
    return '1. Slow the motion and raise contrast for a more cinematic feel.\n2. Add a Particle Constellation overlay in Screen mode.\n3. Try the Midnight Gold palette for warmer highlights. (Fake OpenCode service.)'
  }
  if (kind === 'explain') {
    return 'This composition is built from procedural shader layers with palette-driven highlights and a restrained bloom pass. Adjust Scale or Distortion on the selected layer to explore. (Fake OpenCode service.)'
  }
  return validJsonReply(kind, prompt)
}

function writeRegistration() {
  fs.mkdirSync(path.dirname(registrationFile), { recursive: true })
  fs.writeFileSync(
    registrationFile,
    JSON.stringify({ id: 'fake-local-service', version, url: baseUrl, pid: process.pid, password }, null, 2),
  )
}

function cleanupRegistration() {
  try {
    const current = JSON.parse(fs.readFileSync(registrationFile, 'utf8'))
    if (current.pid === process.pid) fs.unlinkSync(registrationFile)
  } catch {
    // ignore
  }
}

writeRegistration()

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, baseUrl)
  const pathname = url.pathname

  // Debug endpoints for tests (no auth so the Playwright runner can inspect them).
  if (pathname === '/api/_debug/requests' && req.method === 'GET') {
    return send(res, 200, { requests: generateCalls })
  }
  if (pathname === '/api/_debug/reset' && req.method === 'POST') {
    generateCalls = []
    return send(res, 200, { ok: true })
  }

  if (!pathname.startsWith('/api/')) return send(res, 404, { error: 'not found' })
  if (!authorized(req)) return send(res, 401, { error: 'unauthorized' })

  if (pathname === '/api/info' && req.method === 'GET') {
    return send(res, 200, { version, pid: process.pid, urls: [baseUrl], paths: { tmp: os.tmpdir() } })
  }
  if (pathname === '/api/model' && req.method === 'GET') {
    return send(res, 200, { location: LOCATION, data: MODELS })
  }
  if (pathname === '/api/model/default' && req.method === 'GET') {
    return send(res, 200, { location: LOCATION, data: goModel })
  }
  if (pathname === '/api/experimental/generate/text' && req.method === 'POST') {
    const body = await readBody(req)
    const prompt = String(body?.prompt ?? '')
    const model = body?.model ?? null
    const kind = classify(prompt)
    if (!model || typeof model.providerID !== 'string' || typeof model.id !== 'string') {
      return send(res, 400, { data: { message: 'Missing model in generate request.' } })
    }
    generateCalls.push({
      at: Date.now(),
      kind,
      model: { providerID: model.providerID, id: model.id, variant: model.variant ?? null },
      promptLength: prompt.length,
      repair: prompt.includes('Previous reply (truncated)'),
      prompt,
    })
    const isJsonMode = kind === 'create' || kind === 'modify' || kind === 'variation'
    if (flaky && isJsonMode && !prompt.includes('Previous reply (truncated)')) {
      return send(res, 200, { data: { text: 'Sorry, I can only describe the artwork in words, not JSON.' } })
    }
    const text = fakeReply(kind, prompt)
    return send(res, 200, { data: { text } })
  }
  return send(res, 404, { error: 'not found', path: pathname })
})

server.listen(port, '127.0.0.1', () => {
  console.log(
    `[fake-opencode-service] listening on ${baseUrl} (v${version}, password: ${password}) registration: ${registrationFile}${flaky ? ' (flaky first JSON reply)' : ''}`,
  )
})

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    cleanupRegistration()
    process.exit(0)
  })
}
process.on('exit', cleanupRegistration)
