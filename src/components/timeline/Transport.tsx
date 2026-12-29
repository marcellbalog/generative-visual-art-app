import { useRef } from 'react'
import { Camera, LayoutGrid, Pause, Play, Repeat, RotateCcw, Shuffle } from 'lucide-react'
import { useAppStore } from '../../state/store'
import { DURATION_OPTIONS, SPEED_OPTIONS } from '../../types'
import { formatTimeCode } from '../../utils/format'

export function Transport() {
  const recipe = useAppStore((s) => s.project?.recipe ?? null)
  const patchAnimation = useAppStore((s) => s.patchAnimation)
  const setPlayhead = useAppStore((s) => s.setPlayhead)
  const randomize = useAppStore((s) => s.randomize)
  const openVariations = useAppStore((s) => s.openVariations)
  const createSnapshot = useAppStore((s) => s.createSnapshot)

  const resumeRef = useRef(false)

  if (!recipe) return <footer className="transport" />

  const anim = recipe.animation
  const dur = anim.durationSeconds
  const elapsed = anim.normalizedTime * dur
  const durationChoices = Array.from(new Set([...DURATION_OPTIONS, Math.round(dur)])).sort((a, b) => a - b)

  const beginScrub = () => {
    resumeRef.current = anim.playing
    if (anim.playing) patchAnimation({ playing: false }, { markDirty: false })
  }
  const endScrub = () => {
    if (resumeRef.current) {
      resumeRef.current = false
      patchAnimation({ playing: true }, { markDirty: false })
    }
  }

  return (
    <footer className="transport" data-testid="transport">
      <div className="transport-left">
        <button
          className="play-btn"
          onClick={() => patchAnimation({ playing: !anim.playing }, { markDirty: false })}
          title={anim.playing ? 'Pause (Space)' : 'Play (Space)'}
          aria-label={anim.playing ? 'Pause animation' : 'Play animation'}
          data-testid="play-btn"
          data-playing={anim.playing ? 'true' : 'false'}
        >
          {anim.playing ? <Pause size={17} /> : <Play size={17} />}
        </button>
        <button
          className="icon-btn"
          onClick={() => setPlayhead(0)}
          title="Restart from the beginning"
          aria-label="Restart animation"
          data-testid="restart-btn"
        >
          <RotateCcw size={15} />
        </button>
        <button
          className={`icon-btn transport-toggle ${anim.loop ? 'is-on' : ''}`}
          onClick={() => patchAnimation({ loop: !anim.loop }, { markDirty: false })}
          title={anim.loop ? 'Loop is on — click to play once' : 'Loop is off — click to loop'}
          aria-label="Toggle looping"
          aria-pressed={anim.loop}
          data-testid="loop-btn"
        >
          <Repeat size={15} />
        </button>
        <div className="time-code" data-testid="time-code" title="Elapsed / loop duration">
          <span className="time-current">{formatTimeCode(elapsed)}</span>
          <span className="time-sep">/</span>
          <span className="time-total">{formatTimeCode(dur)}</span>
        </div>
      </div>

      <div className="transport-center">
        <input
          className="scrubber transport-scrubber"
          type="range"
          min={0}
          max={1000}
          step={1}
          value={Math.round(anim.normalizedTime * 1000)}
          style={{ ['--fill' as string]: `${anim.normalizedTime * 100}%` }}
          onPointerDown={beginScrub}
          onPointerUp={endScrub}
          onPointerCancel={endScrub}
          onChange={(e) => setPlayhead(Number(e.target.value) / 1000)}
          aria-label="Animation time"
          data-testid="scrubber"
        />
        <div className="scrubber-ticks" aria-hidden="true">
          {[0, 25, 50, 75, 100].map((t) => (
            <span key={t} className="scrubber-tick" style={{ left: `${t}%` }} />
          ))}
        </div>
      </div>

      <div className="transport-right">
        <label className="transport-select" title="Playback speed">
          <span className="transport-select-label">Speed</span>
          <select
            value={anim.speed}
            onChange={(e) => patchAnimation({ speed: Number(e.target.value) }, { markDirty: false })}
            aria-label="Playback speed"
            data-testid="speed-select"
          >
            {SPEED_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>
        <label className="transport-select" title="Loop duration">
          <span className="transport-select-label">Loop</span>
          <select
            value={Math.round(dur)}
            onChange={(e) => patchAnimation({ durationSeconds: Number(e.target.value) }, { markDirty: false })}
            aria-label="Loop duration in seconds"
            data-testid="duration-select"
          >
            {durationChoices.map((d) => (
              <option key={d} value={d}>
                {d}s
              </option>
            ))}
          </select>
        </label>
        <span className="transport-divider" />
        <button
          className="btn btn-secondary transport-action"
          onClick={randomize}
          title="Randomize unlocked parameters and seeds — locked controls stay fixed (R)"
          aria-label="Randomize unlocked parameters"
          data-testid="randomize-btn"
        >
          <Shuffle size={14} /> <span className="btn-label">Randomize</span>
        </button>
        <button
          className="btn btn-variations transport-action"
          onClick={openVariations}
          title="Generate four variations of this composition (V)"
          aria-label="Generate variations"
          data-testid="variations-btn"
        >
          <LayoutGrid size={14} /> <span className="btn-label">Variations</span>
        </button>
        <button
          className="btn btn-secondary transport-action"
          onClick={() => createSnapshot()}
          title="Save a snapshot of this exact frame for compare & restore"
          aria-label="Save snapshot"
          data-testid="snapshot-btn"
        >
          <Camera size={14} /> <span className="btn-label">Snapshot</span>
        </button>
      </div>
    </footer>
  )
}
