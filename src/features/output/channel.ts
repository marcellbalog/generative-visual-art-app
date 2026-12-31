import type { AudioFrame } from '../audio/audioBus'
import type { AudioReactionStyle, EffectRecipe, PreviewQuality } from '../../types'

export const OUTPUT_CHANNEL = 'lumadisplay-output-v1'
export const OUTPUT_WINDOW_NAME = 'lumadisplay-output'

/** Everything the studio sends to the output window to mirror its canvas. */
export interface OutputState {
  recipe: EffectRecipe
  compareRecipe: EffectRecipe | null
  quality: PreviewQuality
  interactionEnabled: boolean
  audioReact: boolean
  audioIntensity: number
  audioStyle: AudioReactionStyle
}

export type StudioToOutputMessage =
  | { type: 'state'; state: OutputState }
  | { type: 'audio'; active: boolean; frame: AudioFrame }
  | { type: 'bye' }

export type OutputToStudioMessage =
  | { type: 'hello' }
  | { type: 'command'; command: 'togglePlay' }

/** `?output=1` renders the clean, chrome-free display window instead of the studio. */
export function isOutputLocation(search: string = window.location.search): boolean {
  return new URLSearchParams(search).get('output') === '1'
}
