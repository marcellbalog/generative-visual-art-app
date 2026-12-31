import { useCallback, useEffect, useRef, useState } from 'react'
import { Maximize2, Minimize2, Pause, Play, X } from 'lucide-react'
import { ArtRenderer } from '../graphics/renderer/ArtRenderer'
import { audioBus, ZERO_AUDIO_FRAME } from '../features/audio/audioBus'
import {
  OUTPUT_CHANNEL,
  type OutputState,
  type OutputToStudioMessage,
  type StudioToOutputMessage,
} from '../features/output/channel'

const ASPECT_RATIOS: Record<string, number | null> = {
  viewport: null,
  '16:9': 16 / 9,
  '1:1': 1,
  '9:16': 9 / 16,
}

const HUD_IDLE_MS = 2400

/**
 * Clean, chrome-free display window (`?output=1`) meant to live on a second
 * screen. It mirrors the studio's current artwork over BroadcastChannel and
 * renders it with its own WebGL renderer at full window size.
 */
export function OutputApp() {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<ArtRenderer | null>(null)
  const channelRef = useRef<BroadcastChannel | null>(null)
  const phaseRef = useRef(0)
  const syncedRef = useRef(false)
  const hudTimer = useRef<number | null>(null)

  const [state, setState] = useState<OutputState | null>(null)
  const [waiting, setWaiting] = useState(true)
  const [renderError, setRenderError] = useState<string | null>(null)
  const [hudVisible, setHudVisible] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [box, setBox] = useState({ w: 0, h: 0 })

  // WebGL renderer for this window.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let renderer: ArtRenderer
    try {
      renderer = new ArtRenderer(canvas, {
        callbacks: {
          onPlayhead: (t) => {
            phaseRef.current = t
          },
          onContextLost: () => setRenderError('The WebGL context was lost on this display.'),
        },
      })
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'WebGL could not be initialised on this display.')
      return
    }
    rendererRef.current = renderer
    return () => {
      rendererRef.current = null
      renderer.dispose()
    }
  }, [])

  // Receive artwork state and audio frames from the studio.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(OUTPUT_CHANNEL)
    channelRef.current = channel

    const sayHello = () => channel.postMessage({ type: 'hello' } satisfies OutputToStudioMessage)
    channel.addEventListener('message', (event: MessageEvent<StudioToOutputMessage>) => {
      const msg = event.data
      if (!msg || typeof msg !== 'object') return

      if (msg.type === 'state') {
        const renderer = rendererRef.current
        if (!renderer) return
        const s = msg.state
        const display = s.compareRecipe ?? s.recipe
        const anim = s.recipe.animation

        setState(s)
        setWaiting(false)
        document.title = `${display.title || 'Output'} · lumadisplay`

        renderer.applyState({
          recipe: s.recipe,
          compareRecipe: s.compareRecipe,
          quality: s.quality,
          interactionEnabled: s.interactionEnabled,
          audioReact: s.audioReact,
          audioIntensity: s.audioIntensity,
          audioStyle: s.audioStyle,
        })

        // First state and paused/compare frames snap exactly to the studio
        // playhead; while both loops play, only correct meaningful drift.
        const target = anim.normalizedTime
        const drift = Math.abs(phaseRef.current - target)
        const wrapDrift = Math.min(drift, Math.abs(1 - drift))
        if (!syncedRef.current || !anim.playing || s.compareRecipe || wrapDrift > 0.03) {
          renderer.seek(target)
          phaseRef.current = target
        }
        syncedRef.current = true
      } else if (msg.type === 'audio') {
        audioBus.active = msg.active
        Object.assign(audioBus.frame, msg.active ? msg.frame : ZERO_AUDIO_FRAME)
      } else if (msg.type === 'bye') {
        audioBus.active = false
        Object.assign(audioBus.frame, ZERO_AUDIO_FRAME)
      }
    })

    sayHello()
    const helloTimer = window.setInterval(() => {
      if (!syncedRef.current) sayHello()
    }, 800)

    return () => {
      window.clearInterval(helloTimer)
      channelRef.current = null
      channel.close()
      audioBus.active = false
      Object.assign(audioBus.frame, ZERO_AUDIO_FRAME)
    }
  }, [])

  // Track available space for aspect-fit sizing.
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect
      setBox({ w: r.width, h: r.height })
    })
    ro.observe(el)
    setBox({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  const aspectKey = state ? (state.compareRecipe ?? state.recipe).canvas.aspectRatio : 'viewport'
  const ar = ASPECT_RATIOS[aspectKey] ?? null
  let frameW = Math.max(1, box.w)
  let frameH = Math.max(1, box.h)
  if (ar) {
    if (frameW / frameH > ar) frameW = frameH * ar
    else frameH = frameW / ar
  }

  useEffect(() => {
    const renderer = rendererRef.current
    if (!renderer || frameW < 2 || frameH < 2) return
    renderer.setViewport(frameW, frameH, window.devicePixelRatio || 1)
  }, [frameW, frameH])

  const wakeHud = useCallback(() => {
    setHudVisible(true)
    if (hudTimer.current) window.clearTimeout(hudTimer.current)
    hudTimer.current = window.setTimeout(() => setHudVisible(false), HUD_IDLE_MS)
  }, [])

  useEffect(() => {
    wakeHud()
    window.addEventListener('pointermove', wakeHud)
    window.addEventListener('pointerdown', wakeHud)
    window.addEventListener('keydown', wakeHud)
    return () => {
      window.removeEventListener('pointermove', wakeHud)
      window.removeEventListener('pointerdown', wakeHud)
      window.removeEventListener('keydown', wakeHud)
      if (hudTimer.current) window.clearTimeout(hudTimer.current)
    }
  }, [wakeHud])

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen().catch(() => {})
  }, [])

  const togglePlayback = useCallback(() => {
    channelRef.current?.postMessage({ type: 'command', command: 'togglePlay' } satisfies OutputToStudioMessage)
  }, [])

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'BUTTON' || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (e.key === ' ') {
        e.preventDefault()
        togglePlayback()
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault()
        toggleFullscreen()
      } else if (e.key === 'Escape' && !document.fullscreenElement) {
        window.close()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleFullscreen, togglePlayback])

  const toUv = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      u: (e.clientX - rect.left) / Math.max(1, rect.width),
      v: 1 - (e.clientY - rect.top) / Math.max(1, rect.height),
    }
  }

  const playing = state?.recipe.animation.playing ?? false
  const title = state ? (state.compareRecipe ?? state.recipe).title : 'lumadisplay output'

  return (
    <div className={`output-root${hudVisible ? '' : ' is-idle'}`} ref={rootRef} data-testid="output-root">
      <div
        className="output-frame"
        data-output-frame
        style={{ width: Math.round(frameW), height: Math.round(frameH) }}
        onPointerMove={(e) => {
          const { u, v } = toUv(e)
          rendererRef.current?.pointerMove(u, v)
        }}
        onPointerLeave={() => rendererRef.current?.pointerLeave()}
        onPointerDown={(e) => {
          const { u, v } = toUv(e)
          rendererRef.current?.pointerDown(u, v)
        }}
        onPointerUp={(e) => {
          const { u, v } = toUv(e)
          rendererRef.current?.pointerMove(u, v)
        }}
        onDoubleClick={toggleFullscreen}
      >
        <canvas ref={canvasRef} className="output-canvas" aria-label="Live artwork output" />
      </div>

      {renderError ? (
        <div className="output-overlay" role="alert">
          <p>{renderError}</p>
          <button className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>
            Reload display
          </button>
        </div>
      ) : waiting ? (
        <div className="output-overlay" role="status">
          <p>Waiting for the studio…</p>
          <p className="output-waiting-sub">Open lumadisplay in another window to mirror its artwork here.</p>
        </div>
      ) : null}

      <div className={`output-hud${hudVisible ? '' : ' is-idle'}`}>
        <span className="output-title">{title}</span>
        {state && !isFullscreen ? <span className="output-tip">Double-click or F for fullscreen</span> : null}
        <span className="output-hud-spacer" />
        {state ? (
          <button
            className="output-hud-btn output-hud-play"
            onClick={togglePlayback}
            aria-label={playing ? 'Pause in studio' : 'Play in studio'}
            title={playing ? 'Pause (Space)' : 'Play (Space)'}
            data-testid="output-play"
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </button>
        ) : null}
        <button
          className="output-hud-btn"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen (F)'}
          data-testid="output-fullscreen"
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
        <button
          className="output-hud-btn"
          onClick={() => window.close()}
          aria-label="Close output window"
          title="Close output"
          data-testid="output-close"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  )
}
