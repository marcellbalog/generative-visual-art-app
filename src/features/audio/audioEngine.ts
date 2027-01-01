// Web Audio engine for music reactivity.
//
// Sources:
//   system - computer / tab audio through getDisplayMedia (Chrome/Edge on Windows can share system audio)
//   input  - an audio input device (e.g. "Stereo Mix" loopback, virtual audio cable, microphone)
//   file   - a local audio file decoded with Web Audio and played in-page
//   demo   - the built-in synthesized demo groove (no permissions required)
//
// Everything is analysed locally with an AnalyserNode; no audio is recorded,
// stored or transmitted. A single requestAnimationFrame loop updates the shared
// audioBus frame that the renderer and the UI meters read.

import { AudioAnalyzer, generateDemoLoop } from './dsp'
import { audioBus, resetAudioBus, type AudioSourceMode } from './audioBus'

export type AudioSurface = 'monitor' | 'window' | 'browser' | null

export interface EngineState {
  active: boolean
  mode: AudioSourceMode | null
  label: string
  playing: boolean
  loop: boolean
  /** True when a live source lost its track and is reconnecting (or waits for a one-click reconnect). */
  interrupted: boolean
  /** Which kind of surface the computer-audio picker shared (a single window/tab ends when it closes). */
  surface: AudioSurface
}

type Listener = (state: EngineState) => void

function friendlyMediaError(err: unknown): string {
  const e = err as { name?: string; message?: string } | null
  switch (e?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Permission was denied or the picker was cancelled.'
    case 'NotFoundError':
      return 'No matching audio device was found.'
    case 'NotReadableError':
      return 'The audio device is busy or cannot be read (is another application using it?).'
    case 'OverconstrainedError':
      return 'That audio device could not satisfy the requested settings.'
    case 'AbortError':
      return 'The media request was aborted.'
    default:
      return e?.message || 'Audio capture failed.'
  }
}

export function supportsSystemAudioCapture(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function'
}

export function supportsAudioInput(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function'
}

class AudioEngine {
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private freq: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(1024))
  private time: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(2048))
  private analyzer = new AudioAnalyzer()

  private mode: AudioSourceMode | null = null
  private label = ''
  private kind: 'stream' | 'buffer' | null = null

  private stream: MediaStream | null = null
  private streamNode: MediaStreamAudioSourceNode | null = null
  private bufferSource: AudioBufferSourceNode | null = null
  private bufferKind: 'file' | 'demo' | null = null
  private fileBuffer: AudioBuffer | null = null
  private demoBuffer: AudioBuffer | null = null
  private bufferOffset = 0
  private bufferStartedAt = 0
  private loop = true
  private playing = false

  private loopRunning = false
  private timer: number | null = null
  private lastTick = 0
  private listeners = new Set<Listener>()

  // Resilience: what the user asked to listen to, and recovery of live sources.
  private want: { mode: 'system' } | { mode: 'input'; deviceId?: string } | null = null
  private interrupted = false
  private surface: AudioSurface = null
  private reconnectTimer: number | null = null
  private reconnectAttempts = 0
  private guardsInstalled = false

  // ------------------------------------------------------------------ state
  getState(): EngineState {
    return {
      active: this.mode !== null && !this.interrupted,
      mode: this.mode,
      label: this.label,
      playing: this.playing,
      loop: this.loop,
      interrupted: this.interrupted,
      surface: this.surface,
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private emit() {
    const snapshot = this.getState()
    for (const l of this.listeners) l(snapshot)
  }

  // ------------------------------------------------------------------ context / loop
  private async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const Ctor: typeof AudioContext | undefined =
        typeof window !== 'undefined' ? window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext : undefined
      if (!Ctor) throw new Error('Web Audio is not supported in this browser.')
      this.ctx = new Ctor()
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 2048
      this.analyser.smoothingTimeConstant = 0.55
      this.analyser.minDecibels = -92
      this.analyser.maxDecibels = -12
      this.freq = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount))
      this.time = new Uint8Array(new ArrayBuffer(this.analyser.fftSize))
      this.ctx.addEventListener('statechange', () => {
        if (this.mode !== null && String(this.ctx?.state) !== 'running') void this.resumeContext()
      })
    }
    if (!this.guardsInstalled && typeof window !== 'undefined') {
      this.guardsInstalled = true
      const nudge = () => {
        if (this.mode !== null) void this.resumeContext()
      }
      window.addEventListener('pointerdown', nudge, true)
      window.addEventListener('keydown', nudge, true)
      window.addEventListener('focus', nudge)
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) nudge()
      })
    }
    await this.resumeContext()
    return this.ctx
  }

  /** Browsers can suspend the AudioContext after OS audio-device changes, sleep or phone-call style interruptions. */
  private async resumeContext(): Promise<void> {
    const ctx = this.ctx
    if (!ctx) return
    const state = String(ctx.state)
    if (state === 'running' || state === 'closed') return
    try {
      await ctx.resume()
    } catch {
      // resume may require a user gesture; the pointerdown/keydown/focus guards retry automatically
    }
  }

  private beginLoop() {
    if (this.loopRunning) return
    this.loopRunning = true
    this.analyzer.reset()
    this.lastTick = performance.now()
    // Timer-driven instead of requestAnimationFrame: rAF stops when the studio
    // window is hidden, minimized or loses the paint race to another window, which
    // used to freeze the analysis while music was still connected.
    this.timer = window.setInterval(this.tick, 33)
  }

  private stopLoop() {
    this.loopRunning = false
    if (this.timer !== null) {
      window.clearInterval(this.timer)
      this.timer = null
    }
    this.analyzer.reset()
    resetAudioBus()
  }

  private tick = () => {
    if (!this.loopRunning) return
    if (!this.ctx || !this.analyser) return
    const now = performance.now()
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastTick) / 1000))
    this.lastTick = now
    this.analyser.getByteFrequencyData(this.freq)
    this.analyser.getByteTimeDomainData(this.time)
    const frame = this.analyzer.process(this.freq, this.time, this.ctx.sampleRate, dt)
    const bus = audioBus.frame
    bus.bass = frame.bass
    bus.low = frame.low
    bus.mid = frame.mid
    bus.high = frame.high
    bus.air = frame.air
    bus.level = frame.level
    bus.beat = frame.beat
    bus.flux = frame.flux
    audioBus.active = this.mode !== null && !this.interrupted
    audioBus.mode = this.mode
    audioBus.label = this.label
  }

  // ------------------------------------------------------------------ low-level source control
  private stopStream() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => {
        t.onended = null
        try {
          t.stop()
        } catch {
          // ignore
        }
      })
      this.stream = null
    }
    if (this.streamNode) {
      try {
        this.streamNode.disconnect()
      } catch {
        // ignore
      }
      this.streamNode = null
    }
  }

  private stopBufferNode() {
    if (this.bufferSource) {
      const src = this.bufferSource
      this.bufferSource = null
      src.onended = null
      try {
        src.stop()
      } catch {
        // already stopped
      }
      try {
        src.disconnect()
      } catch {
        // ignore
      }
    }
  }

  /** Stop whatever is connected and reset analysis, keeping the AudioContext alive. */
  private stopCurrent() {
    this.cancelReconnect()
    this.want = null
    this.interrupted = false
    this.surface = null
    this.stopStream()
    this.stopBufferNode()
    this.kind = null
    this.bufferKind = null
    this.playing = false
    this.bufferOffset = 0
    this.mode = null
    this.label = ''
    this.stopLoop()
  }

  // ------------------------------------------------------------------ live-source recovery
  private cancelReconnect() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.reconnectAttempts = 0
  }

  private rawInputStream(deviceId?: string): Promise<MediaStream> {
    const audio: MediaTrackConstraints = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    }
    if (deviceId) audio.deviceId = { exact: deviceId }
    return navigator.mediaDevices.getUserMedia({ audio, video: false })
  }

  private bindInputStream(stream: MediaStream, ctx: AudioContext): boolean {
    const track = stream.getAudioTracks()[0]
    if (!track) {
      stream.getTracks().forEach((t) => t.stop())
      return false
    }
    this.stream = stream
    this.kind = 'stream'
    this.streamNode = ctx.createMediaStreamSource(stream)
    this.streamNode.connect(this.analyser!)
    const trackLabel = (track.label || '').trim()
    this.label = trackLabel ? `Audio input - ${trackLabel}` : 'Audio input'
    track.onended = () => {
      if (this.stream === stream && this.mode === 'input') this.recoverInput()
    }
    return true
  }

  /** A live input track ended unexpectedly (device unplugged, sleep, driver restart): rebuild it automatically. */
  private recoverInput() {
    const want = this.want
    if (!want || want.mode !== 'input' || this.mode !== 'input') return
    this.stopStream()
    this.interrupted = true
    this.playing = false
    this.emit()
    this.cancelReconnect()
    this.scheduleInputRecovery(350)
  }

  private scheduleInputRecovery(delay: number) {
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer)
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null
      void this.tryRecoverInput()
    }, delay)
  }

  private async tryRecoverInput(): Promise<void> {
    const want = this.want
    if (!want || want.mode !== 'input' || this.mode !== 'input' || !supportsAudioInput()) return
    let ctx: AudioContext | null = null
    try {
      ctx = await this.ensureContext()
    } catch {
      ctx = null
    }
    let stream: MediaStream | null = null
    let fatal = false
    if (ctx) {
      try {
        // After a few misses stop pinning the exact device so the system default can take over.
        stream = await this.rawInputStream(this.reconnectAttempts < 3 ? want.deviceId : undefined)
      } catch (err) {
        const name = (err as { name?: string } | null)?.name
        fatal = name === 'NotAllowedError' || name === 'SecurityError'
      }
    }
    if (this.want !== want || this.mode !== 'input') {
      stream?.getTracks().forEach((t) => t.stop())
      return
    }
    if (stream && ctx) {
      this.reconnectAttempts = 0
      this.interrupted = false
      this.bindInputStream(stream, ctx)
      this.playing = true
      this.beginLoop()
      this.emit()
      return
    }
    if (fatal) {
      // Permission was revoked: keep the interrupted state and wait for the user to press Reconnect.
      this.emit()
      return
    }
    this.reconnectAttempts++
    const delay = Math.min(5000, Math.round(400 * Math.pow(1.6, Math.min(this.reconnectAttempts, 8))))
    this.scheduleInputRecovery(delay)
  }

  /** The shared surface ended (browser "Stop sharing", closed tab/window or ended capture session). */
  private onSystemTrackLost() {
    if (this.mode !== 'system') return
    this.stopStream()
    this.stopLoop()
    this.surface = null
    this.playing = false
    this.interrupted = true
    this.emit()
  }

  /**
   * One-click reconnect after an interruption. Must be called from a user
   * gesture because browsers require one for getDisplayMedia / getUserMedia.
   */
  async reconnect(): Promise<void> {
    const want = this.want
    if (!want || !this.interrupted) return
    if (want.mode === 'system') {
      await this.startSystem()
    } else {
      await this.startInput(want.deviceId)
    }
  }

  private currentBufferPosition(buffer: AudioBuffer, looping: boolean): number {
    if (!this.ctx) return this.bufferOffset
    const elapsed = Math.max(0, this.ctx.currentTime - this.bufferStartedAt)
    if (looping) return elapsed % buffer.duration
    return Math.min(buffer.duration, elapsed)
  }

  private playBuffer(kind: 'file' | 'demo', offset: number) {
    const ctx = this.ctx
    const analyser = this.analyser
    if (!ctx || !analyser) return
    const buffer = kind === 'demo' ? this.demoBuffer : this.fileBuffer
    if (!buffer) return
    this.stopBufferNode()
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = kind === 'demo' ? true : this.loop
    src.connect(analyser)
    // Local files and the demo are played out loud; captured computer/input audio must NOT be
    // routed back to the speakers (that would cause echo or feedback).
    src.connect(ctx.destination)
    const startAt = offset >= buffer.duration - 0.03 ? 0 : Math.max(0, offset)
    const myBuffer = buffer
    src.onended = () => {
      if (this.bufferSource !== src) return
      if (!src.loop && this.playing) {
        this.bufferSource = null
        this.playing = false
        this.bufferOffset = myBuffer.duration
        this.emit()
      }
    }
    src.start(0, startAt)
    this.bufferSource = src
    this.bufferKind = kind
    this.kind = 'buffer'
    this.bufferOffset = startAt
    this.bufferStartedAt = ctx.currentTime - startAt
    this.playing = true
    this.beginLoop()
    this.emit()
  }

  // ------------------------------------------------------------------ public controls
  stop() {
    this.stopCurrent()
    this.emit()
  }

  /** System / tab audio via the browser's screen-share picker (audio only is kept). */
  async startSystem(): Promise<void> {
    if (!supportsSystemAudioCapture()) {
      throw new Error(
        'This browser cannot capture screen or tab audio. Use "Audio input" (for example Stereo Mix or a loopback device) or the "Audio file" source instead.',
      )
    }
    const ctx = await this.ensureContext()
    const options = {
      video: true,
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        suppressLocalAudioPlayback: false,
      },
      systemAudio: 'include',
      preferCurrentTab: false,
    } as unknown as DisplayMediaStreamOptions
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getDisplayMedia(options)
    } catch (err) {
      throw new Error(`System audio capture could not start: ${friendlyMediaError(err)}`)
    }
    const audioTracks = stream.getAudioTracks()
    if (audioTracks.length === 0) {
      stream.getTracks().forEach((t) => t.stop())
      throw new Error(
        "No audio track was shared. In the browser dialog choose 'Entire screen' or the tab playing music and switch ON 'Share system audio' / 'Share tab audio'. On macOS, Chrome cannot capture system audio through screen sharing - use an audio input loopback (Stereo Mix / BlackHole) or an audio file instead.",
      )
    }
    // Keep the picker's video track live but disabled instead of stopping it:
    // closing the video track can make Chrome tear down the whole capture session
    // (and the shared audio with it). A disabled track delivers no frames and is
    // stopped together with the audio in stopStream().
    stream.getVideoTracks().forEach((t) => {
      t.enabled = false
    })

    this.stopCurrent()
    this.stream = stream
    this.kind = 'stream'
    this.mode = 'system'
    this.want = { mode: 'system' }
    const track = audioTracks[0]
    const displaySurface = (track.getSettings() as MediaTrackSettings & { displaySurface?: string }).displaySurface
    this.surface = displaySurface === 'monitor' || displaySurface === 'window' || displaySurface === 'browser' ? displaySurface : null
    this.streamNode = ctx.createMediaStreamSource(stream)
    this.streamNode.connect(this.analyser!)
    const trackLabel = (track.label || '').trim()
    this.label = trackLabel && !/^system audio$/i.test(trackLabel) ? `Shared audio - ${trackLabel}` : 'Shared computer audio'
    track.onended = () => {
      if (this.stream === stream && this.mode === 'system') this.onSystemTrackLost()
    }
    this.playing = true
    this.beginLoop()
    this.emit()
  }

  /** Microphone, line-in, "Stereo Mix" or a virtual loopback device. */
  async startInput(deviceId?: string): Promise<void> {
    if (!supportsAudioInput()) {
      throw new Error('This browser cannot access audio inputs. Try the "Audio file" source instead.')
    }
    const ctx = await this.ensureContext()
    let stream: MediaStream
    try {
      stream = await this.rawInputStream(deviceId)
    } catch (err) {
      throw new Error(`Audio input could not start: ${friendlyMediaError(err)}`)
    }
    if (stream.getAudioTracks().length === 0) {
      stream.getTracks().forEach((t) => t.stop())
      throw new Error('No audio input track was provided by the browser.')
    }
    this.stopCurrent()
    this.mode = 'input'
    this.want = { mode: 'input', deviceId: deviceId || undefined }
    this.bindInputStream(stream, ctx)
    this.playing = true
    this.beginLoop()
    this.emit()
  }

  /** Decode a local audio file and play + analyse it (looping by default). */
  async startFile(file: File): Promise<void> {
    if (file.size > 200 * 1024 * 1024) throw new Error('That audio file is larger than 200 MB. Try a shorter track.')
    const ctx = await this.ensureContext()
    let buffer: AudioBuffer
    try {
      const data = await file.arrayBuffer()
      buffer = await ctx.decodeAudioData(data)
    } catch {
      throw new Error('Could not decode that file as audio. Try MP3, WAV, OGG, M4A or FLAC.')
    }
    this.stopCurrent()
    this.fileBuffer = buffer
    this.mode = 'file'
    this.label = file.name.slice(0, 80) || 'Audio file'
    this.loop = true
    this.bufferOffset = 0
    this.playBuffer('file', 0)
  }

  /** Built-in synthesized demo groove so anyone can preview music reactivity instantly. */
  async startDemo(): Promise<void> {
    const ctx = await this.ensureContext()
    if (!this.demoBuffer || this.demoBuffer.sampleRate !== ctx.sampleRate) {
      const data = generateDemoLoop(ctx.sampleRate)
      const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate)
      buffer.copyToChannel(data, 0)
      this.demoBuffer = buffer
    }
    this.stopCurrent()
    this.mode = 'demo'
    this.label = 'Built-in demo loop'
    this.loop = true
    this.bufferOffset = 0
    this.playBuffer('demo', 0)
  }

  /** Pause/resume local playback. Captured live streams are controlled by their source instead. */
  togglePlayback() {
    if (this.kind !== 'buffer' || !this.bufferKind) return
    const buffer = this.bufferKind === 'demo' ? this.demoBuffer : this.fileBuffer
    if (!buffer) return
    if (this.playing) {
      this.bufferOffset = this.currentBufferPosition(buffer, this.bufferKind === 'demo' ? true : this.loop)
      this.stopBufferNode()
      this.playing = false
      this.emit()
    } else {
      this.playBuffer(this.bufferKind, this.bufferOffset)
    }
  }

  restartPlayback() {
    if (this.kind !== 'buffer' || !this.bufferKind) return
    this.bufferOffset = 0
    this.playBuffer(this.bufferKind, 0)
  }

  setLoop(loop: boolean) {
    this.loop = loop
    if (this.bufferSource && this.bufferKind === 'file') {
      this.bufferSource.loop = loop
    }
    this.emit()
  }
}

export const audioEngine = new AudioEngine()
