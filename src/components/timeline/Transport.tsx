import { Camera, LayoutGrid, Pause, Play, Shuffle } from 'lucide-react'
import { useAppStore } from '../../state/store'
import { SPEED_OPTIONS } from '../../types'

export function Transport() {
  const recipe = useAppStore((s) => s.project?.recipe ?? null)
  const patchAnimation = useAppStore((s) => s.patchAnimation)
  const randomize = useAppStore((s) => s.randomize)
  const openVariations = useAppStore((s) => s.openVariations)
  const createSnapshot = useAppStore((s) => s.createSnapshot)

  if (!recipe) return <footer className="transport" />

  const anim = recipe.animation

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
