// Protocol-compatible fake OpenCode server for verification only.
// It implements the handful of endpoints the lumadisplay bridge uses through the
// official @opencode-ai/sdk client, so the real OpenCode provider code path can
// be exercised without an OpenCode installation.
//
// Usage: node scripts/fake-opencode.mjs  (listens on 127.0.0.1:4096)
//   FAKE_OPENCODE_PASSWORD=secret  → requires HTTP Basic auth (opencode:secret)
//   FAKE_OPENCODE_FLAKY=1          → first reply per session is invalid (tests repair retry)
//   FAKE_OPENCODE_PORT=4096

import http from 'node:http'

const port = Number(process.env.FAKE_OPENCODE_PORT ?? 4096)
const password = process.env.FAKE_OPENCODE_PASSWORD ?? ''
const flaky = process.env.FAKE_OPENCODE_FLAKY === '1'

const PARAM_BY_PRESET = {
  chromaticCurrent: 'scale',
  liquidSilk: 'gloss',
  nebulaBloom: 'stars',
  auroraVeil: 'wave',
  tidalInterference: 'sharpness',
  kaleidoBloom: 'petals',
  topographicReverie: 'lineWidth',
  particleConstellation: 'twinkle',
  organicCells: 'glow',
}

const sessions = new Map()
let sessionCounter = 0
let promptCounter = 0

function send(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) })
  res.end(text)
}

function authorized(req) {
  if (!password) return true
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

function layerFromContext(text, fallbackPreset) {
  const m = /Current composition context:\s*(\{[\s\S]*?\})\s*\n\nUser request/s.exec(text) || /Current composition:\s*(\{[\s\S]*?\})\s*\n\nRequest/s.exec(text)
  if (!m) return { id: '', presetId: fallbackPreset, locked: [] }
  try {
    const ctx = JSON.parse(m[1])
    const layer = ctx.layers.find((l) => l.isSelected) ?? ctx.layers[0]
    return { id: layer.id, presetId: layer.presetId, locked: layer.lockedParams ?? [] }
  } catch {
    return { id: '', presetId: fallbackPreset, locked: [] }
  }
}

function fakeReply(userText) {
  // Explain / directions (plain text; checked first because their prompts embed the recipe JSON)
  if (/Do not output JSON or code/i.test(userText)) {
    if (/three specific, actionable creative directions/i.test(userText)) {
      return '1. Slow the motion and raise Contrast slightly for a more cinematic feel.\n2. Add a Particle Constellation layer in Screen mode at 55% opacity for depth.\n3. Switch the palette to Midnight Gold for warmer highlights. (Fake OpenCode test server.)'
    }
    return 'This composition relies on procedural shader layers with palette-driven highlights and a restrained bloom pass. The selected layer contributes the main structure; adjust Scale or Distortion to explore. (Fake OpenCode test server.)'
  }

  // Variation request
  if (/"recipes"/.test(userText) && /exactly 4/.test(userText)) {
    const ctx = layerFromContext(userText, 'chromaticCurrent')
    const preset = ctx.presetId ?? 'chromaticCurrent'
    const typeOf = (id) =>
      id === 'particleConstellation' ? 'particleField' : id === 'organicCells' ? 'organicPattern' : ['tidalInterference', 'kaleidoBloom', 'topographicReverie'].includes(id) ? 'wavePattern' : 'proceduralField'
    const type = typeOf(preset)
    const palettes = ['violet-tide', 'caustic-ice', 'theatre-plum', 'midnight-gold']
    const key = PARAM_BY_PRESET[preset] ?? 'glow'
    const params = { paletteId: palettes[0] }
    if (!ctx.locked.includes('paletteId') && !ctx.locked.includes('palette')) params.paletteId = palettes[0]
    if (!ctx.locked.includes(key)) {
      if (key === 'stars') params[key] = 0.8
      else if (key === 'wave') params[key] = 1.1
      else if (key === 'sharpness') params[key] = 1.1
      else if (key === 'petals') params[key] = 0.8
      else if (key === 'lineWidth') params[key] = 0.7
      else if (key === 'twinkle') params[key] = 0.7
      else if (key === 'glow') params[key] = 1.1
      else if (key === 'gloss') params[key] = 1.1
      else params[key] = 1.1
    }
    const recipes = [0, 1, 2, 3].map((i) => {
      const p = { ...params }
      if (!ctx.locked.includes('paletteId') && !ctx.locked.includes('palette')) p.paletteId = palettes[(i + 1) % 4]
      return {
        title: `Fake OpenCode Variation ${i + 1}`,
        description: `Variation ${i + 1} produced by the fake OpenCode test server.`,
        layers: [
          {
            type,
            presetId: preset,
            name: `Fake ${i + 1}`,
            enabled: true,
            opacity: 1,
            blendMode: 'normal',
            seed: 40000 + i * 1111,
            params: p,
          },
        ],
      }
    })
    return JSON.stringify({ recipes })
  }

  // Modify request
  if (/Modify ONLY the selected layer/.test(userText)) {
    const ctx = layerFromContext(userText, 'chromaticCurrent')
    const key = PARAM_BY_PRESET[ctx.presetId] ?? 'glow'
    const params = {}
    if (!ctx.locked.includes(key)) params[key] = key === 'stars' || key === 'twinkle' ? 0.75 : key === 'wave' ? 1.2 : 1.05
    const patch = { params }
    if (!ctx.locked.includes('seed')) patch.seed = 61001
    return JSON.stringify({
      layerId: ctx.id,
      patch,
      note: `Fake OpenCode tuned ${Object.keys(params).join(', ') || 'nothing'} on the selected layer.`,
    })
  }

  // Create request
  if (/"layers"/.test(userText)) {
    const deep = /violet|nebula|space|glacier|teal|cool/i.test(userText)
    return JSON.stringify({
      title: 'Fake OpenCode Silk',
      description: 'A glossy liquid surface generated by the protocol-compatible fake OpenCode server.',
      layers: [
        {
          type: 'proceduralField',
          presetId: 'liquidSilk',
          name: 'Liquid Silk',
          enabled: true,
          opacity: 1,
          blendMode: 'normal',
          seed: 24680,
          params: { scale: 1.05, distortion: 0.6, gloss: 1.1, chroma: 0.75, paletteId: deep ? 'glacier-silk' : 'solar-silk' },
        },
      ],
    })
  }

  // Explain / directions (plain text)
  if (/three specific, actionable creative directions/i.test(userText)) {
    return '1. Slow the motion and raise Contrast slightly for a more cinematic feel.\n2. Add a Particle Constellation layer in Screen mode at 55% opacity for depth.\n3. Switch the palette to Midnight Gold for warmer highlights. (Fake OpenCode test server.)'
  }
  return 'This composition relies on procedural shader layers with palette-driven highlights and a restrained bloom pass. The selected layer contributes the main structure; adjust Scale or Distortion to explore. (Fake OpenCode test server.)'
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`)
  const path = url.pathname

  if (path === '/config' && req.method === 'GET') {
    if (!authorized(req)) return send(res, 401, { error: 'unauthorized' })
    return send(res, 200, { model: 'fake/fake-creative' })
  }
  if (path === '/config/providers' && req.method === 'GET') {
    if (!authorized(req)) return send(res, 401, { error: 'unauthorized' })
    return send(res, 200, {
      providers: [
        {
          id: 'fake',
          name: 'Fake OpenCode Provider',
          models: { 'fake-creative': { id: 'fake-creative', name: 'Fake Creative' }, 'fake-fast': { id: 'fake-fast', name: 'Fake Fast' } },
        },
      ],
      default: { fake: 'fake-creative' },
    })
  }
  if (!authorized(req)) return send(res, 401, { error: 'unauthorized' })

  if (path === '/session' && req.method === 'POST') {
    await readBody(req)
    const id = `ses_fake_${++sessionCounter}`
    sessions.set(id, { prompts: 0 })
    return send(res, 200, { id, title: 'lumadisplay Studio' })
  }
  const msgMatch = /^\/session\/([^/]+)\/message$/.exec(path)
  if (msgMatch && req.method === 'POST') {
    const sid = msgMatch[1]
    const body = await readBody(req)
    const sess = sessions.get(sid) ?? { prompts: 0, firstText: '' }
    sessions.set(sid, sess)
    promptCounter++
    let text = (body.parts ?? []).filter((p) => p.type === 'text').map((p) => p.text).join('\n')
    // Simulate conversation history: repair turns still refer to the original request.
    if (/^Your previous reply was rejected/.test(text) && sess.firstText) text = sess.firstText
    else if (!sess.firstText) sess.firstText = text
    const valid = Array.isArray(body.parts) && typeof body.system === 'string' && body.model && body.model.providerID === 'fake'
    sess.prompts++
    let replyText
    if (!valid) replyText = 'Invalid request payload.'
    else if (flaky && sess.prompts === 1 && /Respond with exactly this JSON shape/.test(text)) replyText = 'Sorry, I can only describe the art in words, not JSON.'
    else replyText = '```json\n' + fakeReply(text) + '\n```'
    return send(res, 200, {
      info: { id: `msg_${promptCounter}`, role: 'assistant', sessionID: sid },
      parts: [{ id: `part_${promptCounter}`, type: 'text', text: replyText }],
    })
  }
  const delMatch = /^\/session\/([^/]+)$/.exec(path)
  if (delMatch && req.method === 'DELETE') {
    sessions.delete(delMatch[1])
    return send(res, 200, {})
  }
  const abortMatch = /^\/session\/([^/]+)\/abort$/.exec(path)
  if (abortMatch && req.method === 'POST') {
    return send(res, 200, {})
  }
  return send(res, 404, { error: 'not found', path })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`[fake-opencode] listening on http://127.0.0.1:${port}${password ? ' (basic auth required)' : ''}${flaky ? ' (flaky first reply)' : ''}`)
})
