import type { Catalog, ModifyContextRecipe } from '../schemas.js'

export const AI_SYSTEM_PROMPT = `You are the creative recipe assistant inside lumadisplay, a generative visual art studio.
You translate visual intent into validated, typed lumadisplay recipes. You never write code, GLSL, HTML, JavaScript or shell commands.
Your only output is a SINGLE JSON object (no markdown fences, no commentary, no tool calls) that follows the requested schema and only uses approved presets, palettes, blend modes and parameter names from the catalog below.

RENDERING MODEL
- Layers render in array order: the first layer is the bottom, the last layer is on top.
- Each layer renders a full frame. A top layer with blendMode "normal" and opacity 1 replaces everything below it.
- Use "normal" for the base layer. Additional layers composite on top: "screen" or "add" with opacity 0.45-0.9 is good for luminous overlays; "multiply" darkens.
- Prefer 1-3 layers for coherent artwork. Every layer must be a complete, valid layer with its own seed and palette.
- Aesthetic direction: dark, atmospheric, gallery-quality, intentional negative space, restrained highlights, no over-saturation or muddy noise.
- Seeds are integers from 0 to 999999. Colours are hex "#RRGGBB".
- Parameters hold ABSOLUTE values, not deltas. Only use parameter keys that belong to the chosen preset.
- For colours set params.paletteId to an approved palette id (and optionally params.palette to 5 hex stops ordered dark -> bright).`

export function catalogSummary(catalog: Catalog): string {
  const lines: string[] = []
  lines.push('APPROVED PRESETS:')
  for (const p of catalog.presets) {
    const params = p.params
      .filter((x) => x.key !== 'palette' && x.key !== 'paletteId')
      .map((x) => {
        if (x.type === 'number' || x.type === 'seed') {
          const range = x.min !== undefined && x.max !== undefined ? `${x.min}..${x.max}` : 'number'
          return `${x.key}(${x.type} ${range}, default ${String(x.defaultValue)})`
        }
        if (x.type === 'select') {
          const opts = (x.options ?? []).map((o) => `${o.value}=${o.label}`).join('|')
          return `${x.key}(select: ${opts})`
        }
        return `${x.key}(${x.type})`
      })
    lines.push(
      `- "${p.id}" | type: ${p.type} | name: ${p.name} | defaultPaletteId: ${p.defaultPaletteId ?? 'n/a'} | ${p.description ?? ''}`,
    )
    lines.push(`  params: paletteId(approved palette id), palette(2-5 hex stops, optional), ${params.join(', ')}`)
  }
  lines.push('')
  lines.push('APPROVED PALETTES (ordered dark -> bright):')
  for (const pal of catalog.palettes) {
    lines.push(`- "${pal.id}" (${pal.name}): ${pal.colors.join(', ')}`)
  }
  lines.push('')
  lines.push(`BLEND MODES: ${(catalog.blendModes ?? ['normal', 'add', 'screen', 'multiply']).join(', ')}. Max layers: ${catalog.maxLayers ?? 8}.`)
  return lines.join('\n')
}

export function createPrompt(prompt: string, catalog: Catalog, variant: boolean): string {
  if (variant) {
    return `Create four DISTINCT visual variations for this request: "${prompt}".
Make them clearly different directions (different palettes, seeds, structures or approved presets as appropriate) while each remains coherent and beautiful.
Respond with exactly this JSON shape:
{ "recipes": [ { "title": string, "description": string, "layers": [ LAYER, ... ] }, ... exactly 4 objects ... ] }
LAYER = { "type": "<effect type>", "presetId": "<preset id>", "name": string, "enabled": true, "opacity": 0-1, "blendMode": "normal|add|screen|multiply", "seed": integer, "params": { "paletteId": "<approved id>", other approved keys with absolute values } }`
  }
  return `Create a new composition for this request: "${prompt}".
Respond with exactly this JSON shape:
{ "title": string (max 6 words), "description": string (one sentence), "layers": [ LAYER, ... ] }
LAYER = { "type": "<effect type>", "presetId": "<preset id>", "name": string, "enabled": true, "opacity": 0-1, "blendMode": "normal|add|screen|multiply", "seed": integer, "params": { "paletteId": "<approved id>", other approved keys with absolute values } }`
}

export function modifyPrompt(
  prompt: string,
  catalog: Catalog,
  recipe: ModifyContextRecipe | undefined,
  selectedLayerId: string | undefined,
): string {
  const selected = recipe?.layers.find((l) => l.id === selectedLayerId) ?? recipe?.layers[0]
  const compact = {
    title: recipe?.title,
    selectedLayerId: selected?.id,
    layers: (recipe?.layers ?? []).map((l) => ({
      id: l.id,
      type: l.type,
      presetId: l.presetId,
      lockedParams: l.lockedParams ?? [],
      params: l.params,
      isSelected: l.id === selected?.id,
    })),
  }
  return `Current composition context:
${JSON.stringify(compact)}

User request: "${prompt}"

Modify ONLY the selected layer (layerId "${selected?.id}"). Do not redesign or replace the whole composition, and never change other layers.
Respond with exactly this JSON shape:
{ "layerId": "${selected?.id}", "patch": { "params": { "<approved param key>": <new absolute value>, ... }, "seed"?: integer, "opacity"?: 0-1, "blendMode"?: "normal|add|screen|multiply", "presetId"?: "<approved preset id of the same effect type>" }, "title"?: string, "description"?: string, "note": string (one sentence describing what changed) }
Rules:
- Include only the params you want to change, using absolute values within the catalog ranges.
- Locked parameters are preserved automatically; do not try to change them.
- For "palette" changes use "paletteId" with an approved palette id.
- Keep the interpretation subtle when the request is subtle.`
}

export function variationPrompt(
  prompt: string,
  catalog: Catalog,
  recipe: ModifyContextRecipe | undefined,
): string {
  const compact = {
    title: recipe?.title,
    layers: (recipe?.layers ?? []).map((l) => ({
      id: l.id,
      type: l.type,
      presetId: l.presetId,
      lockedParams: l.lockedParams ?? [],
      params: l.params,
    })),
  }
  return `Current composition:
${JSON.stringify(compact)}

Request: "${prompt || 'Give me four fresh variations of this composition.'}"

Create FOUR variations of this composition. Each variation must be a complete recipe with its own layers, seeds and palettes. Keep every locked parameter identical to the current composition. Vary palettes, seeds and unlocked parameters; you may switch to a different approved preset if the request asks for it or if it keeps the same visual direction.
Respond with exactly this JSON shape:
{ "recipes": [ { "title": string, "description": string, "layers": [ LAYER, ... ] }, ... exactly 4 ... ] }
LAYER = { "type": "<effect type>", "presetId": "<preset id>", "name": string, "enabled": true, "opacity": 0-1, "blendMode": "normal|add|screen|multiply", "seed": integer, "params": { "paletteId": "<approved id>", other approved keys with absolute values } }`
}

export function explainPrompt(
  mode: 'explain' | 'directions',
  prompt: string,
  recipe: ModifyContextRecipe | undefined,
): string {
  const context = JSON.stringify({ title: recipe?.title, layers: recipe?.layers ?? [] })
  if (mode === 'directions') {
    return `Composition context: ${context}

Request: "${prompt || 'Suggest three directions that would make this feel more cinematic.'}"

Give three specific, actionable creative directions for this composition using approved preset and parameter names from the catalog. Keep the advice practical and concise (max 160 words total). Respond in plain text with a short bulleted list. Do not output JSON or code.`
  }
  return `Composition context: ${context}

Request: "${prompt || 'Explain how this composition works.'}"

In plain text (max 180 words), explain which layers and parameters create the composition's look, where the glow or highlights come from, how motion works, and one or two parameters the user could tweak to explore further. Refer to actual layer names and parameter labels. Do not output JSON or code.`
}
