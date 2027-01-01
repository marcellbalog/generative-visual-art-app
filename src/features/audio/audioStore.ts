import { create } from 'zustand'
import { useAppStore } from '../../state/store'
import { audioEngine, type AudioSurface, type EngineState } from './audioEngine'
import { audioBus, type AudioSourceMode } from './audioBus'

export interface AudioDeviceOption {
  deviceId: string
  label: string
}

type BusyKind = 'system' | 'input' | 'file' | 'demo'

interface AudioUiState {
  mode: AudioSourceMode | null
  label: string
  playing: boolean
  loop: boolean
  interrupted: boolean
  surface: AudioSurface
  busy: BusyKind | null
  error: string | null
  devices: AudioDeviceOption[]
  selectedDeviceId: string
  fileName: string | null

  startSystem: () => Promise<void>
  refreshDevices: () => Promise<void>
  startInput: () => Promise<void>
  chooseFile: (file: File) => Promise<void>
  startDemo: () => Promise<void>
  togglePlay: () => void
  restart: () => void
  setLoop: (loop: boolean) => void
  stop: () => Promise<void>
  reconnect: () => Promise<void>
  setSelectedDevice: (id: string) => void
  clearError: () => void
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export const useAudioStore = create<AudioUiState>()((set, get) => {
  const run = async (kind: BusyKind, fn: () => Promise<void>) => {
    if (get().busy) return
    set({ busy: kind, error: null })
    try {
      await fn()
      // Connecting a source turns reactivity on so music has an immediate effect.
      const app = useAppStore.getState()
      if (!app.ui.audioReact) app.setAudioReact(true)
      if (kind === 'input') await get().refreshDevices()
    } catch (err) {
      set({ error: messageOf(err) })
    } finally {
      set({ busy: null })
    }
  }

  return {
    mode: null,
    label: '',
    playing: false,
    loop: true,
    interrupted: false,
    surface: null,
    busy: null,
    error: null,
    devices: [],
    selectedDeviceId: '',
    fileName: null,

    startSystem: () => run('system', async () => audioEngine.startSystem()),

    refreshDevices: async () => {
      try {
        if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
          set({ devices: [] })
          return
        }
        const all = await navigator.mediaDevices.enumerateDevices()
        const inputs = all
          .filter((d) => d.kind === 'audioinput')
          .map((d, i) => ({ deviceId: d.deviceId, label: (d.label || '').trim() || `Audio input ${i + 1}` }))
        set((s) => ({
          devices: inputs,
          selectedDeviceId: inputs.some((d) => d.deviceId === s.selectedDeviceId) ? s.selectedDeviceId : '',
        }))
      } catch {
        set({ devices: [] })
      }
    },

    startInput: () => run('input', async () => audioEngine.startInput(get().selectedDeviceId || undefined)),

    chooseFile: (file) =>
      run('file', async () => {
        await audioEngine.startFile(file)
        set({ fileName: file.name })
      }),

    startDemo: () => run('demo', async () => audioEngine.startDemo()),

    togglePlay: () => {
      audioEngine.togglePlayback()
      const st = audioEngine.getState()
      set({ playing: st.playing, loop: st.loop, mode: st.mode, label: st.label })
    },

    restart: () => {
      audioEngine.restartPlayback()
    },

    setLoop: (loop) => {
      audioEngine.setLoop(loop)
      set({ loop })
    },

    stop: async () => {
      audioEngine.stop()
      set({ mode: null, label: '', playing: false, interrupted: false, surface: null, error: null, busy: null })
    },

    reconnect: () => {
      const kind: BusyKind = get().mode === 'input' ? 'input' : 'system'
      return run(kind, async () => {
        await audioEngine.reconnect()
      })
    },

    setSelectedDevice: (id) => set({ selectedDeviceId: id }),
    clearError: () => set({ error: null }),
  }
})

// Keep the store in sync with the engine (e.g. when the user stops sharing from the browser bar
// or a non-looping file reaches its end).
audioEngine.subscribe((state: EngineState) => {
  useAudioStore.setState({
    mode: state.mode,
    label: state.label,
    playing: state.playing,
    loop: state.loop,
    interrupted: state.interrupted,
    surface: state.surface,
  })
})

/** True when a live source is connected and audio frames are flowing. */
export function isAudioLive(): boolean {
  return audioBus.active
}
