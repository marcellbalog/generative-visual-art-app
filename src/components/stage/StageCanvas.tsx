import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { ArtRenderer } from '../../graphics/renderer/ArtRenderer'
import { registerActiveRenderer } from '../../graphics/renderer/bridge'
import { useAppStore } from '../../state/store'

type StoreSnapshot = ReturnType<typeof useAppStore.getState>

function toRendererInput(s: StoreSnapshot) {
  return {
    recipe: s.project!.recipe,
    compareRecipe: s.ui.compareRecipe,
    quality: s.ui.quality,
    interactionEnabled: s.ui.interactionEnabled,
    audioReact: s.ui.audioReact,
    audioIntensity: s.ui.audioIntensity,
    audioStyle: s.ui.audioStyle,
  }
}

/**
 * Owns the WebGL renderer for the studio preview. The renderer is created once
 * per mount (or rendererKey change) and receives store updates through a
 * subscription — it is never re-created on slider or state changes.
 */
export function StageCanvas() {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<ArtRenderer | null>(null)
  const rendererKey = useAppStore((s) => s.ui.rendererKey)
  const hydrated = useAppStore((s) => s.hydrated)

  useEffect(() => {
    if (!hydrated) return
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    let renderer: ArtRenderer
    try {
      renderer = new ArtRenderer(canvas, {
        callbacks: {
          onPlayhead: (t) => useAppStore.getState().setPlayhead(t, true),
          onEnded: () => useAppStore.getState().patchAnimation({ playing: false }, { markDirty: false }),
          onContextLost: (message) => {
            const st = useAppStore.getState()
            st.setUI({ contextLost: true })
            st.pushToast(message, 'error')
          },
        },
      })
    } catch (err) {
      const st = useAppStore.getState()
      const msg = err instanceof Error ? err.message : String(err)
      st.setUI({ contextLost: true })
      st.pushToast(`WebGL could not be initialised in this browser: ${msg}`, 'error')
      return
    }
    rendererRef.current = renderer
    registerActiveRenderer(renderer)

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      if (rect.width < 2 || rect.height < 2) return
      renderer.setViewport(rect.width, rect.height, window.devicePixelRatio || 1)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)

    let prev = useAppStore.getState()
    if (prev.project) {
      renderer.seek(prev.project.recipe.animation.normalizedTime)
      renderer.applyState(toRendererInput(prev))
    }
    const unsub = useAppStore.subscribe((s) => {
      if (!s.project) {
        prev = s
        return
      }
      if (s.seekToken !== prev.seekToken) {
        renderer.seek(s.project.recipe.animation.normalizedTime)
      }
      renderer.applyState(toRendererInput(s))
      prev = s
    })

    return () => {
      unsub()
      ro.disconnect()
      registerActiveRenderer(null)
      rendererRef.current = null
      renderer.dispose()
    }
  }, [rendererKey, hydrated])

  const toUv = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      u: (e.clientX - rect.left) / Math.max(1, rect.width),
      v: 1 - (e.clientY - rect.top) / Math.max(1, rect.height),
    }
  }

  return (
    <div
      ref={wrapRef}
      className="stage-canvas-wrap"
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
    >
      <canvas ref={canvasRef} className="stage-canvas" data-testid="stage-canvas" aria-label="Live generative artwork preview" />
    </div>
  )
}
