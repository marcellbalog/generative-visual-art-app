import { useEffect } from 'react'
import { useAppStore } from '../../state/store'
import { audioBus, ZERO_AUDIO_FRAME } from '../audio/audioBus'
import {
  OUTPUT_CHANNEL,
  type OutputState,
  type OutputToStudioMessage,
  type StudioToOutputMessage,
} from './channel'

/**
 * Mirrors the studio's artwork state to any open output window over
 * BroadcastChannel. Structural edits are sent immediately; while playing, the
 * playhead is re-broadcast at ~5 Hz so the two windows stay in sync, and live
 * audio frames are forwarded at ~30 Hz for music reactivity on the other screen.
 */
export function useOutputSync() {
  const hydrated = useAppStore((s) => s.hydrated)

  useEffect(() => {
    if (!hydrated || typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(OUTPUT_CHANNEL)

    let lastStructKey = ''
    let lastPhase = -1
    let lastStateSentAt = 0
    let hadAudio = false
    let lastAudioSentAt = 0
    let raf = 0

    const sendState = (force: boolean) => {
      const s = useAppStore.getState()
      const project = s.project
      if (!project) return
      const { recipe } = project
      const { animation, ...recipeRest } = recipe
      const { normalizedTime, ...animRest } = animation
      const state: OutputState = {
        recipe,
        compareRecipe: s.ui.compareRecipe,
        quality: s.ui.quality,
        interactionEnabled: s.ui.interactionEnabled,
        audioReact: s.ui.audioReact,
        audioIntensity: s.ui.audioIntensity,
        audioStyle: s.ui.audioStyle,
      }
      const structKey = JSON.stringify({
        recipe: { ...recipeRest, animation: animRest },
        compareRecipe: state.compareRecipe,
        quality: state.quality,
        interactionEnabled: state.interactionEnabled,
        audioReact: state.audioReact,
        audioIntensity: state.audioIntensity,
        audioStyle: state.audioStyle,
      })
      const now = performance.now()
      const phaseChanged = normalizedTime !== lastPhase
      const due = now - lastStateSentAt > 200
      if (!force && structKey === lastStructKey && !(phaseChanged && due)) return
      lastStructKey = structKey
      lastPhase = normalizedTime
      lastStateSentAt = now
      channel.postMessage({ type: 'state', state } satisfies StudioToOutputMessage)
    }

    const unsubscribe = useAppStore.subscribe(() => sendState(false))
    sendState(true)

    const onMessage = (event: MessageEvent<OutputToStudioMessage>) => {
      const msg = event.data
      if (!msg || typeof msg !== 'object') return
      if (msg.type === 'hello') {
        sendState(true)
      } else if (msg.type === 'command' && msg.command === 'togglePlay') {
        const st = useAppStore.getState()
        const anim = st.project?.recipe.animation
        if (anim) st.patchAnimation({ playing: !anim.playing }, { markDirty: false })
      }
    }
    channel.addEventListener('message', onMessage)

    const pumpAudio = (now: number) => {
      raf = requestAnimationFrame(pumpAudio)
      if (now - lastAudioSentAt < 33) return
      lastAudioSentAt = now
      if (audioBus.active) {
        hadAudio = true
        channel.postMessage({
          type: 'audio',
          active: true,
          frame: { ...audioBus.frame },
        } satisfies StudioToOutputMessage)
      } else if (hadAudio) {
        hadAudio = false
        channel.postMessage({ type: 'audio', active: false, frame: ZERO_AUDIO_FRAME } satisfies StudioToOutputMessage)
      }
    }
    raf = requestAnimationFrame(pumpAudio)

    const onPageHide = () => {
      channel.postMessage({ type: 'bye' } satisfies StudioToOutputMessage)
    }
    window.addEventListener('pagehide', onPageHide)

    return () => {
      window.removeEventListener('pagehide', onPageHide)
      cancelAnimationFrame(raf)
      unsubscribe()
      channel.removeEventListener('message', onMessage)
      channel.close()
    }
  }, [hydrated])
}
