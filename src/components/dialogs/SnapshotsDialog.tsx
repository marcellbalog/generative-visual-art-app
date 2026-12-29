import { useState } from 'react'
import { Camera, Check, Copy, GitCompare, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { Modal } from '../common/Modal'
import { useAppStore } from '../../state/store'
import { getPreset } from '../../effects/registry'
import { formatTimeCode, timeAgo } from '../../utils/format'

export function SnapshotsDialog() {
  const snapshots = useAppStore((s) => s.project?.snapshots ?? [])
  const createSnapshot = useAppStore((s) => s.createSnapshot)
  const renameSnapshot = useAppStore((s) => s.renameSnapshot)
  const deleteSnapshot = useAppStore((s) => s.deleteSnapshot)
  const restoreSnapshot = useAppStore((s) => s.restoreSnapshot)
  const startCompare = useAppStore((s) => s.startCompare)
  const closeModal = useAppStore((s) => s.closeModal)
  const pushToast = useAppStore((s) => s.pushToast)

  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')

  const handleCreate = () => {
    createSnapshot(newName.trim() || undefined)
    setNewName('')
  }

  return (
    <Modal
      title="Snapshots & compare"
      subtitle="Capture named versions inside this project, compare them on the canvas, or restore them at any time."
      icon={<Camera size={17} />}
      size="lg"
      onClose={closeModal}
      testId="snapshots-modal"
    >
      <div className="snapshot-create-row">
        <input
          className="text-input"
          placeholder={`Snapshot ${snapshots.length + 1} (name optional)`}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleCreate()
          }}
          aria-label="New snapshot name"
          data-testid="snapshot-name-input"
        />
        <button className="btn btn-primary" onClick={handleCreate} data-testid="snapshot-create-btn">
          <Plus size={14} /> Save snapshot
        </button>
      </div>

      {snapshots.length === 0 ? (
        <div className="snapshot-empty">
          <Camera size={24} />
          <h3>No snapshots yet</h3>
          <p>
            Press <strong>Snapshot</strong> in the transport bar (or save one above) to capture the current layers, seed,
            palette and playhead time. Snapshots live inside the project and survive reloads.
          </p>
        </div>
      ) : (
        <div className="snapshot-grid" data-testid="snapshot-list">
          {snapshots.map((snap) => {
            const editing = editingId === snap.id
            const enabled = snap.recipe.layers.filter((l) => l.enabled)
            const top = enabled[enabled.length - 1]
            const topPreset = top ? getPreset(top.presetId) : null
            return (
              <article className="snapshot-card" key={snap.id} data-snapshot-id={snap.id}>
                <div className="snapshot-thumb">
                  {snap.thumbnail ? (
                    <img src={snap.thumbnail} alt={`Snapshot ${snap.name}`} draggable={false} />
                  ) : (
                    <div className="snapshot-thumb-fallback">
                      <span className="shimmer" />
                      <span>{snap.recipe.title}</span>
                    </div>
                  )}
                </div>
                <div className="snapshot-body">
                  {editing ? (
                    <div className="snapshot-rename-row">
                      <input
                        className="text-input text-input-sm"
                        value={editName}
                        autoFocus
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            renameSnapshot(snap.id, editName)
                            setEditingId(null)
                          }
                          if (e.key === 'Escape') setEditingId(null)
                        }}
                        aria-label="Snapshot name"
                        data-testid="snapshot-rename-input"
                      />
                      <button
                        className="icon-btn icon-btn-xs"
                        onClick={() => {
                          renameSnapshot(snap.id, editName)
                          setEditingId(null)
                        }}
                        aria-label="Confirm rename"
                      >
                        <Check size={13} />
                      </button>
                      <button className="icon-btn icon-btn-xs" onClick={() => setEditingId(null)} aria-label="Cancel rename">
                        <X size={13} />
                      </button>
                    </div>
                  ) : (
                    <div className="snapshot-title-row">
                      <h3 className="snapshot-name">{snap.name}</h3>
                      <button
                        className="icon-btn icon-btn-xs"
                        onClick={() => {
                          setEditingId(snap.id)
                          setEditName(snap.name)
                        }}
                        title="Rename snapshot"
                        aria-label={`Rename ${snap.name}`}
                      >
                        <Pencil size={12} />
                      </button>
                    </div>
                  )}
                  <p className="snapshot-meta">
                    {timeAgo(snap.createdAt)} · {formatTimeCode(snap.recipe.animation.normalizedTime * snap.recipe.animation.durationSeconds)} ·{' '}
                    {snap.recipe.layers.length} layer{snap.recipe.layers.length === 1 ? '' : 's'}
                    {topPreset ? ` · ${topPreset.name}` : ''}
                  </p>
                  <div className="snapshot-actions">
                    <button
                      className="btn btn-sm btn-secondary"
                      onClick={() => {
                        startCompare(snap.recipe, snap.name)
                        closeModal()
                        pushToast(`Comparing with "${snap.name}" — use the bar above the canvas`, 'info')
                      }}
                      title="Preview this snapshot on the canvas without changing your project"
                      data-testid="snapshot-compare"
                    >
                      <GitCompare size={13} /> Compare
                    </button>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => restoreSnapshot(snap.id)}
                      title="Replace the current recipe with this snapshot (undo is available)"
                      data-testid="snapshot-restore"
                    >
                      <RotateCcw size={13} /> Restore
                    </button>
                    <button
                      className="icon-btn icon-btn-sm danger-hover snapshot-delete"
                      onClick={() => deleteSnapshot(snap.id)}
                      title="Delete snapshot"
                      aria-label={`Delete snapshot ${snap.name}`}
                      data-testid="snapshot-delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <div className="snapshots-help">
        <div>
          <Copy size={13} /> <strong>Compare</strong> shows the snapshot on the canvas; your project is untouched until you press
          Apply in the compare bar.
        </div>
        <div>
          <RotateCcw size={13} /> <strong>Restore</strong> loads the full snapshot recipe as the current composition, with undo.
        </div>
      </div>
    </Modal>
  )
}
