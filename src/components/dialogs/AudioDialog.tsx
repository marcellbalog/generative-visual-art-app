import { useEffect, useRef } from 'react'
import {
  Activity,
  AlertCircle,
  AudioLines,
  CircleStop,
  FolderOpen,
  Loader2,
  MonitorSpeaker,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { Modal } from '../common/Modal'
import { useAppStore } from '../../state/store'
import { useAudioStore } from '../../features/audio/audioStore'
import { audioBus, type AudioFrame } from '../../features/audio/audioBus'
import { supportsSystemAudioCapture, supportsAudioInput } from '../../features/audio/audioEngine'
import { AUDIO_REACTION_STYLES } from '../../features/audio/reaction'

const BARS: { key: keyof AudioFrame; label: string; color: string }[] = [
  { key: 'bass', label: 'Bass', color: '#a78bfa' },
  { key: 'low', label: 'Low', color: '#8e97f5' },
  { key: 'mid', label: 'Mid', color: '#6dd6e8' },
  { key: 'high', label: 'High', color: '#8fe3c4' },
  { key: 'air', label: 'Air', color: '#f3b87a' },
]

function AudioMeter() {
  const barRefs = useRef<(HTMLDivElement | null)[]>([])
  const beatRef = useRef<HTMLSpanElement>(null)
  const levelRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let raf = 0
    const render = () => {
      raf = requestAnimationFrame(render)
      const f = audioBus.frame
      const values = [f.bass, f.low, f.mid, f.high, f.air]
      for (let i = 0; i < values.length; i++) {
        const el = barRefs.current[i]
        if (el) el.style.height = `${Math.max(2, Math.min(1, values[i]) * 100).toFixed(1)}%`
      }
      if (beatRef.current) beatRef.current.style.opacity = String(0.22 + Math.min(1, f.beat) * 0.78)
      if (levelRef.current) levelRef.current.textContent = `${Math.round(Math.min(1, f.level) * 100)}%`
    }
    raf = requestAnimationFrame(render)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="audio-meter-card" data-testid="audio-meter">
      <div className="audio-meter-head">
        <span className="audio-meter-title">
          <Activity size={13} /> Live analysis
        </span>
      </div>
      <div className="audio-meter-body">
        <div className="audio-bars" aria-hidden="true">
          {BARS.map((b, i) => (
            <div className="audio-bar-col" key={b.key}>
              <div className="audio-bar-track">
                <div
                  className="audio-bar-fill"
                  ref={(el) => {
                    barRefs.current[i] = el
                  }}
                  style={{ background: b.color }}
                />
              </div>
              <span className="audio-bar-label">{b.label}</span>
            </div>
          ))}
        </div>
        <div className="audio-meter-side">
          <div className="audio-beat">
            <span className="audio-beat-dot" ref={beatRef} />
            <span>Beat</span>
          </div>
          <div className="audio-level">
            Level <span className="mono" ref={levelRef}>0%</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export function AudioDialog() {
  const closeModal = useAppStore((s) => s.closeModal)
  const audioReact = useAppStore((s) => s.ui.audioReact)
  const audioIntensity = useAppStore((s) => s.ui.audioIntensity)
  const audioStyle = useAppStore((s) => s.ui.audioStyle)
  const setAudioReact = useAppStore((s) => s.setAudioReact)
  const setAudioIntensity = useAppStore((s) => s.setAudioIntensity)
  const setAudioStyle = useAppStore((s) => s.setAudioStyle)
  const audio = useAudioStore()
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void useAudioStore.getState().refreshDevices()
  }, [])

  const systemSupported = supportsSystemAudioCapture()
  const inputSupported = supportsAudioInput()
  const anyBusy = audio.busy !== null
  const interrupted = audio.interrupted
  const active = audio.mode !== null && !interrupted
  const isBufferSource = audio.mode === 'file' || audio.mode === 'demo'
  const intensityPct = ((audioIntensity - 0.2) / 1.8) * 100
  const styleInfo = AUDIO_REACTION_STYLES.find((o) => o.id === audioStyle) ?? AUDIO_REACTION_STYLES[0]

  return (
    <Modal
      title="Music reactivity"
      subtitle="React to music from your computer, an audio input, a local file or the built-in demo loop."
      icon={<AudioLines size={17} />}
      size="lg"
      onClose={closeModal}
      testId="audio-modal"
    >
      <section className="audio-top">
        <div className="audio-top-row">
          <div>
            <div className="audio-top-title">
              Music reactive mode
              {audioReact && active ? (
                <span className="audio-live-pill">
                  <span className="audio-live-dot" /> Live
                </span>
              ) : null}
            </div>
            <p className="audio-top-desc">
              Drives zoom, glow, colour and per-preset shape responses, even while the transport is paused. Pick how
              the music should move the artwork.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={audioReact}
            aria-label="Music reactive mode"
            className={`switch ${audioReact ? 'is-on' : ''}`}
            onClick={() => setAudioReact(!audioReact)}
            data-testid="audio-react-toggle"
          >
            <span className="switch-thumb" />
          </button>
        </div>
        <div className="audio-intensity-row">
          <label htmlFor="audio-intensity" className="param-label">
            <span className="param-label-text">Reactivity intensity</span>
          </label>
          <input
            id="audio-intensity"
            className="slider slider-compact"
            type="range"
            min={0.2}
            max={2}
            step={0.05}
            value={audioIntensity}
            style={{ ['--fill' as string]: `${Math.max(0, Math.min(100, intensityPct))}%` }}
            onChange={(e) => setAudioIntensity(Number(e.target.value))}
            data-testid="audio-intensity"
          />
          <span className="mono audio-intensity-val">{audioIntensity.toFixed(2)}×</span>
        </div>
        <div className="audio-style-block">
          <div className="audio-style-head">
            <span className="param-label">
              <span className="param-label-text">Reaction style</span>
            </span>
            <span className="audio-style-current">{styleInfo.hint}</span>
          </div>
          <div className="audio-style-seg" role="radiogroup" aria-label="Music reaction style">
            {AUDIO_REACTION_STYLES.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={audioStyle === o.id}
                className={`audio-style-btn ${audioStyle === o.id ? 'is-active' : ''}`}
                onClick={() => setAudioStyle(o.id)}
                title={o.description}
                data-testid={`audio-style-${o.id}`}
              >
                <span className="audio-style-name">{o.label}</span>
                <span className="audio-style-hint">{o.hint}</span>
              </button>
            ))}
          </div>
          <p className="audio-style-desc" data-testid="audio-style-desc">
            {styleInfo.description}
          </p>
        </div>
      </section>

      <div className="audio-source-state-row">
        <span className="audio-source-state" data-testid="audio-source-state">
          {active ? (
            <>
              <span className="audio-live-dot" /> Listening to <strong>{audio.label}</strong>
              {audio.mode === 'system' ? ' · computer audio' : audio.mode === 'input' ? ' · audio input' : audio.mode === 'demo' ? ' · built-in demo' : isBufferSource ? (audio.playing ? ' · playing' : ' · paused') : ''}
            </>
          ) : interrupted ? (
            <span className="audio-lost-text">
              <AlertCircle size={13} />
              {audio.mode === 'system'
                ? 'Computer audio connection was lost — reconnect to keep reacting.'
                : 'Audio input lost — reconnecting automatically…'}
            </span>
          ) : (
            'No audio source connected — choose a source below.'
          )}
        </span>
        {active || interrupted ? (
          <div className="audio-active-actions">
            {interrupted ? (
              <button
                className="btn btn-sm btn-primary"
                onClick={() => void audio.reconnect()}
                disabled={anyBusy}
                data-testid="audio-reconnect-btn"
              >
                {audio.busy ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Reconnect
              </button>
            ) : null}
            {active && isBufferSource ? (
              <>
                <button className="btn btn-sm btn-secondary" onClick={audio.togglePlay} data-testid="audio-play-toggle">
                  {audio.playing ? <Pause size={13} /> : <Play size={13} />} {audio.playing ? 'Pause' : 'Play'}
                </button>
                <button className="icon-btn icon-btn-sm" onClick={audio.restart} title="Restart from the beginning" aria-label="Restart audio">
                  <RotateCcw size={13} />
                </button>
                {audio.mode === 'file' ? (
                  <button
                    className={`btn btn-sm ${audio.loop ? 'btn-variations' : 'btn-ghost'}`}
                    onClick={() => audio.setLoop(!audio.loop)}
                    aria-pressed={audio.loop}
                    title="Loop the audio file"
                    data-testid="audio-loop-toggle"
                  >
                    <Repeat size={13} /> Loop {audio.loop ? 'on' : 'off'}
                  </button>
                ) : null}
              </>
            ) : null}
            <button className="btn btn-sm audio-stop-btn" onClick={() => void audio.stop()} data-testid="audio-stop-btn">
              <CircleStop size={13} /> Stop audio
            </button>
          </div>
        ) : null}
      </div>

      {audio.mode === 'system' && !interrupted && audio.surface && audio.surface !== 'monitor' ? (
        <p className="audio-source-hint audio-surface-hint" data-testid="audio-surface-hint">
          Sharing a single {audio.surface === 'browser' ? 'tab' : 'window'} — capture ends if it closes. For a lasting
          connection, reconnect and choose Entire screen.
        </p>
      ) : null}

      <AudioMeter />

      {audio.error ? (
        <div className="inline-alert inline-alert-error" role="alert" data-testid="audio-error">
          <AlertCircle size={15} />
          <div className="ai-error-body">
            <span>{audio.error}</span>
            <div className="ai-error-actions">
              <button className="text-btn" onClick={audio.clearError}>
                Dismiss
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="audio-sources">
        <section className={`audio-source-card ${audio.mode === 'system' && !interrupted ? 'is-active' : ''}`} data-source="system">
          <div className="audio-source-head">
            <span className="audio-source-icon">
              <MonitorSpeaker size={15} />
            </span>
            <div>
              <h3>Computer audio</h3>
              <span className="audio-source-tag">System sound / tab audio</span>
            </div>
          </div>
          <p className="audio-source-desc">Capture whatever is playing on your computer.</p>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => void audio.startSystem()}
            disabled={anyBusy || !systemSupported}
            data-testid="audio-start-system"
          >
            {audio.busy === 'system' ? <Loader2 size={13} className="spin" /> : <MonitorSpeaker size={13} />}
            {audio.mode === 'system' && !interrupted
              ? 'Change shared audio…'
              : audio.mode === 'system' && interrupted
                ? 'Reconnect computer audio…'
                : 'Share computer audio…'}
          </button>
          <details className="audio-help">
            <summary>How to share system audio</summary>
            <p>
              In the browser dialog choose <strong>Entire screen</strong> and enable <strong>Share system audio</strong>.
              Entire screen keeps capturing when other windows open or close; a single shared tab or window stops when it
              closes. Chrome and Edge on Windows can capture system sound; on macOS use an audio input or file instead.
            </p>
          </details>
          {!systemSupported ? <p className="audio-source-hint warn-text">Screen/tab audio capture is not available in this browser.</p> : null}
        </section>

        <section className={`audio-source-card ${audio.mode === 'input' && !interrupted ? 'is-active' : ''}`} data-source="input">
          <div className="audio-source-head">
            <span className="audio-source-icon">
              <Radio size={15} />
            </span>
            <div>
              <h3>Audio input</h3>
              <span className="audio-source-tag">Stereo Mix · loopback · microphone</span>
            </div>
          </div>
          <p className="audio-source-desc">Use Stereo Mix or a virtual loopback device to route your computer&apos;s output back in.</p>
          <div className="audio-input-row">
            <select
              className="select-input"
              value={audio.selectedDeviceId}
              onChange={(e) => audio.setSelectedDevice(e.target.value)}
              disabled={anyBusy || !inputSupported}
              aria-label="Audio input device"
              data-testid="audio-device-select"
            >
              <option value="">System default input</option>
              {audio.devices.map((d, i) => (
                <option key={`${d.deviceId}-${i}`} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
            <button
              className="icon-btn icon-btn-sm"
              onClick={() => void audio.refreshDevices()}
              title="Refresh device list"
              aria-label="Refresh audio input devices"
            >
              <RefreshCw size={13} />
            </button>
          </div>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => void audio.startInput()}
            disabled={anyBusy || !inputSupported}
            data-testid="audio-start-input"
          >
            {audio.busy === 'input' ? <Loader2 size={13} className="spin" /> : <Radio size={13} />}
            {audio.mode === 'input' ? (interrupted ? 'Reconnect this input' : 'Switch to this input') : 'Use this input'}
          </button>
          <details className="audio-help">
            <summary>Setup help</summary>
            <p>
              Enable <strong>Stereo Mix</strong> in Windows sound settings, or use a loopback device. Microphones pick up
              room sound — lower the intensity for a cleaner reaction.
            </p>
          </details>
          {!inputSupported ? <p className="audio-source-hint warn-text">Audio input capture is not available in this browser.</p> : null}
        </section>

        <section className={`audio-source-card ${audio.mode === 'file' ? 'is-active' : ''}`} data-source="file">
          <div className="audio-source-head">
            <span className="audio-source-icon">
              <FolderOpen size={15} />
            </span>
            <div>
              <h3>Audio file</h3>
              <span className="audio-source-tag">Local track</span>
            </div>
          </div>
          <p className="audio-source-desc">Play a track from your computer while it drives the artwork.</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            className="sr-only"
            data-testid="audio-file-input"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void audio.chooseFile(file)
              e.target.value = ''
            }}
          />
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={anyBusy}
            data-testid="audio-choose-file"
          >
            {audio.busy === 'file' ? <Loader2 size={13} className="spin" /> : <FolderOpen size={13} />}
            {audio.mode === 'file' ? 'Choose another file…' : 'Choose audio file…'}
          </button>
          <p className="audio-source-hint">MP3, WAV, OGG, M4A or FLAC — decoded locally.</p>
        </section>

        <section className={`audio-source-card audio-source-demo ${audio.mode === 'demo' ? 'is-active' : ''}`} data-source="demo">
          <div className="audio-source-head">
            <span className="audio-source-icon">
              <Sparkles size={15} />
            </span>
            <div>
              <h3>Built-in demo loop</h3>
              <span className="audio-source-tag">No music handy?</span>
            </div>
          </div>
          <p className="audio-source-desc">A synthesized 112 BPM groove generated in your browser.</p>
          <button
            className="btn btn-variations btn-sm"
            onClick={() => void audio.startDemo()}
            disabled={anyBusy}
            data-testid="audio-start-demo"
          >
            {audio.busy === 'demo' ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
            {audio.mode === 'demo' ? 'Restart demo loop' : 'Play demo loop'}
          </button>
        </section>
      </div>

      <p className="audio-privacy">
        <ShieldCheck size={13} />
        <span>
          Analysed locally in your browser — nothing is recorded or uploaded. End capture any time with{' '}
          <strong>Stop audio</strong> or the browser&apos;s “Stop sharing” control.
        </span>
      </p>
    </Modal>
  )
}
