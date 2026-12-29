import { BLEND_MODES, MAX_LAYERS } from '../../types'
import { CURATED_PALETTES } from '../../effects/palettes'
import { PRESETS } from '../../effects/registry'

/**
 * The approved catalog sent to the local bridge so prompts and validation only
 * ever reference real presets, palettes and parameter names.
 */
export function buildAiCatalog() {
  return {
    presets: PRESETS.map((p) => ({
      id: p.id,
      type: p.type,
      name: p.name,
      description: p.description,
      defaultPaletteId: p.defaultPaletteId,
      durationSeconds: p.durationSeconds,
      interactive: p.interactive,
      params: p.params.map((d) => ({
        key: d.key,
        label: d.label,
        type: d.type,
        min: d.min,
        max: d.max,
        step: d.step,
        options: d.options,
        defaultValue: d.defaultValue,
      })),
    })),
    palettes: CURATED_PALETTES.map((p) => ({ id: p.id, name: p.name, colors: p.colors })),
    blendModes: BLEND_MODES,
    maxLayers: MAX_LAYERS,
  }
}
