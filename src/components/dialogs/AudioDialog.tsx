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
          <Activity size={13} /> Live analysis <span className="muted">(local only)</span>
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
  const setAudioReact = useAppStore((s) => s.setAudioReact)
  const setAudioIntensity = useAppStore((s) => s.setAudioIntensity)
  const audio = useAudioStore()
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void useAudioStore.getState().refreshDevices()
  }, [])

  const systemSupported = supportsSystemAudioCapture()
  const inputSupported = supportsAudioInput()
  const anyBusy = audio.busy !== null
  const active = audio.mode !== null
  const isBufferSource = audio.mode === 'file' || audio.mode === 'demo'
  const intensityPct = ((audioIntensity - 0.2) / 1.8) * 100

  return (
    <Modal
      title="Music reactivity"
      subtitle="Make the artwork pulse, ripple and glow along with music playing on your computer. Works for system audio, line-in / Stereo Mix, local files and a built-in demo loop."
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
              Drives zoom, shimmer, bloom, beat rings and per-preset responses from the live audio analysis — even while the
              transport is paused. Turning this off keeps your audio connected but returns the artwork to its normal loop.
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
      </section>

      <div className="audio-source-state-row">
        <span className="audio-source-state" data-testid="audio-source-state">
          {active ? (
            <>
              <span className="audio-live-dot" /> Listening to <strong>{audio.label}</strong>
              {audio.mode === 'system' ? ' · computer audio' : audio.mode === 'input' ? ' · audio input' : audio.mode === 'demo' ? ' · built-in demo' : isBufferSource ? (audio.playing ? ' · playing' : ' · paused') : ''}
            </>
          ) : (
            'No audio source connected — choose a source below.'
          )}
        </span>
        {active ? (
          <div className="audio-active-actions">
            {isBufferSource ? (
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
        <section className={`audio-source-card ${audio.mode === 'system' ? 'is-active' : ''}`} data-source="system">
          <div className="audio-source-head">
            <span className="audio-source-icon">
              <MonitorSpeaker size={15} />
            </span>
            <div>
              <h3>Computer audio</h3>
              <span className="audio-source-tag">System sound / tab audio</span>
            </div>
          </div>
          <p className="audio-source-desc">
            Capture whatever is playing on your computer: music in another app, browser, or a tab. Video is discarded
            immediately — only sound is analysed.
          </p>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => void audio.startSystem()}
            disabled={anyBusy || !systemSupported}
            data-testid="audio-start-system"
          >
            {audio.busy === 'system' ? <Loader2 size={13} className="spin" /> : <MonitorSpeaker size={13} />}
            {audio.mode === 'system' ? 'Change shared audio…' : 'Share computer audio…'}
          </button>
          <p className="audio-source-hint">
            In the browser dialog choose <strong>Entire screen</strong> (or the tab playing music) and switch on{' '}
            <strong>Share system audio</strong> / <strong>Share tab audio</strong>. Chrome and Edge on Windows support system
            audio capture; on macOS Chrome cannot share system sound — use a loopback input or an audio file instead.
          </p>
          {!systemSupported ? <p className="audio-source-hint warn-text">Screen/tab audio capture is not available in this browser.</p> : null}
        </section>

        <section className={`audio-source-card ${audio.mode === 'input' ? 'is-active' : ''}`} data-source="input">
          <div className="audio-source-head">
            <span className="audio-source-icon">
              <Radio size={15} />
            </span>
            <div>
              <h3>Audio input</h3>
              <span className="audio-source-tag">Stereo Mix · loopback · microphone</span>
            </div>
          </div>
          <p className="audio-source-desc">
            Use an input device. On Windows, enable <strong>Stereo Mix</strong> in Sound settings to route everything your PC
            plays through an input; virtual loopback devices work on any OS.
          </p>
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
            {audio.mode === 'input' ? 'Switch to this input' : 'Use this input'}
          </button>
          <p className="audio-source-hint">
            Device names appear after the browser grants permission. Microphones pick up room sound, so use them at lower
            intensity for a more musical reaction.
          </p>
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
          <p className="audio-source-desc">
            Pick a song from your computer. It plays right here and drives the artwork with its full mix — ideal for
            rehearsing a reactive set or testing presets offline.
          </p>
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
          <p className="audio-source-hint">MP3, WAV, OGG, M4A or FLAC. The file is decoded and analysed locally — nothing is uploaded.</p>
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
          <p className="audio-source-desc">
            A synthesized 112 BPM groove (kick, snare, hats, bass, pad and sparkle arpeggio) generated in your browser so you
            can preview the reactivity instantly.
          </p>
          <button
            className="btn btn-variations btn-sm"
            onClick={() => void audio.startDemo()}
            disabled={anyBusy}
            data-testid="audio-start-demo"
          >
            {audio.busy === 'demo' ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
            {audio.mode === 'demo' ? 'Restart demo loop' : 'Play demo loop'}
          </button>
          <p className="audio-source-hint">Plays audibly through your speakers while driving the artwork with its bass, mids and highs.</p>
        </section>
      </div>

      <p className="audio-privacy">
        <ShieldCheck size={13} />
        <span>
          Privacy: all analysis happens locally in your browser with the Web Audio API. No audio is recorded, stored or sent
          anywhere. Computer-audio capture only runs while sharing is active — stop it any time with <strong>Stop audio</strong>{' '}
          or the browser's “Stop sharing” control.
        </span>
      </p>
    </Modal>
  )
}
