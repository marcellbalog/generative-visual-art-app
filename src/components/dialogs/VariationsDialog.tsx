import { useMemo } from 'react'
import { Check, LayoutGrid, Loader2, Lock, RefreshCw, Shuffle } from 'lucide-react'
import { Modal } from '../common/Modal'
import { useAppStore } from '../../state/store'

export function VariationsDialog() {
  const variations = useAppStore((s) => s.variations)
  const layers = useAppStore((s) => s.project?.recipe.layers ?? [])
  const closeModal = useAppStore((s) => s.closeModal)
  const regenerate = useAppStore((s) => s.regenerateVariations)
  const applyVariation = useAppStore((s) => s.applyVariation)

  const lockedCount = useMemo(() => layers.reduce((n, l) => n + l.lockedParams.length, 0), [layers])

  return (
    <Modal
      title="Variations"
      subtitle="Four constrained variations of the current recipe. Locked controls and the seeds you locked stay untouched."
      icon={<LayoutGrid size={17} />}
      size="xl"
      onClose={closeModal}
      testId="variations-modal"
      footer={
        <div className="variations-footer">
          <span className="variations-foot-note">
            <Lock size={12} /> {lockedCount > 0 ? `${lockedCount} control${lockedCount === 1 ? '' : 's'} locked` : 'No controls locked'} · variations only change unlocked values, seeds and palettes
          </span>
          <button className="btn btn-secondary" onClick={regenerate} data-testid="reroll-variations">
            <RefreshCw size={14} /> Re-roll variations
          </button>
        </div>
      }
    >
      <div className="variations-grid" data-testid="variations-grid">
        {variations.items.map((item, i) => (
          <article className="variation-card" key={item.id} data-testid={`variation-card-${i}`}>
            <div className={`variation-thumb ${item.thumbnail ? '' : 'is-loading'}`}>
              {item.thumbnail ? (
                <img src={item.thumbnail} alt={`Variation ${i + 1}: ${item.label}`} draggable={false} />
              ) : (
                <>
                  <span className="shimmer" />
                  <span className="variation-loading">
                    <Loader2 size={16} className="spin" /> Rendering preview…
                  </span>
                </>
              )}
            </div>
            <div className="variation-body">
              <div className="variation-head">
                <span className="variation-index">{i + 1}</span>
                <h3 className="variation-label">{item.label}</h3>
              </div>
              <p className="variation-hint">{item.hint}</p>
              <button
                className="btn btn-primary btn-sm variation-apply"
                onClick={() => applyVariation(item.id)}
                disabled={variations.loading && !item.thumbnail}
                data-testid={`apply-variation-${i}`}
              >
                <Check size={13} /> Apply variation {i + 1}
              </button>
            </div>
          </article>
        ))}
      </div>
      {variations.error ? (
        <div className="inline-alert inline-alert-error" role="alert">
          <Shuffle size={14} /> <span>{variations.error}</span>
        </div>
      ) : null}
    </Modal>
  )
}
