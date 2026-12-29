// Live verification against the real local OpenCode app service on this machine.
// Sends one small create request + one explain request through a running bridge
// (npm run dev or npm start). Manual use only — it consumes a little model usage.
//   npx tsx scripts/check-real-opencode.ts http://127.0.0.1:8787
import { buildAiCatalog } from '../src/features/ai/catalog'

const base = process.argv[2] ?? 'http://127.0.0.1:8787'

async function main() {
  const catalog = buildAiCatalog()
  const status = await (await fetch(`${base}/api/ai/status`)).json()
  console.log('STATUS', JSON.stringify({ state: status.state, backend: status.backend, version: status.version, model: status.defaultModel?.label, provider: status.defaultModel?.providerID }))

  const createRes = await fetch(`${base}/api/ai/recipe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'create',
      prompt: 'A slow aurora of luminous ribbons, mostly teal and violet, with a quiet dark centre',
      catalog,
    }),
  })
  const createBody = await createRes.json()
  if (!createRes.ok) {
    console.log('CREATE FAILED', createRes.status, createBody)
    return
  }
  const result = createBody.result
  console.log('CREATE OK', JSON.stringify({ provider: createBody.provider, model: createBody.model?.label, title: result.title, description: result.description, layers: result.layers.map((l: any) => ({ presetId: l.presetId, seed: l.seed, blendMode: l.blendMode, opacity: l.opacity, params: l.params })) }, null, 1))

  const explainRes = await fetch(`${base}/api/ai/explain`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'explain',
      prompt: 'Explain which layers create the glow in one short sentence.',
      catalog,
      context: {
        recipe: {
          title: result.title,
          layers: result.layers.map((l: any, i: number) => ({
            id: `layer-${i + 1}`,
            type: 'proceduralField',
            presetId: l.presetId,
            lockedParams: [],
            params: l.params,
          })),
        },
      },
    }),
  })
  const explainBody = await explainRes.json()
  console.log('EXPLAIN', explainRes.status, explainRes.ok ? explainBody.text : JSON.stringify(explainBody))
}

main().catch((err) => {
  console.error('CHECK FAILED', err)
  process.exit(1)
})
