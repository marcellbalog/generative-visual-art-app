import { useRef, useState } from 'react'
import {
  Camera,
  Copy,
  Download,
  FileJson,
  FolderOpen,
  Layers,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
import { useAppStore } from '../../state/store'
import type { ArtProject } from '../../types'
import { projectFileText } from '../../schemas/recipe'
import { downloadBlob } from '../../graphics/export/offscreen'
import { slugify } from '../../utils/id'
import { timeAgo } from '../../utils/format'
import { Modal } from '../common/Modal'

function exportProjectJson(project: ArtProject) {
  const text = projectFileText(project)
  downloadBlob(new Blob([text], { type: 'application/json' }), `${slugify(project.name)}.lumadisplay.json`)
}

export function ProjectList() {
  const projects = useAppStore((s) => s.projects)
  const current = useAppStore((s) => s.project)
  const newProject = useAppStore((s) => s.newProject)
  const openProject = useAppStore((s) => s.openProject)
  const duplicateProject = useAppStore((s) => s.duplicateProject)
  const deleteProject = useAppStore((s) => s.deleteProject)
  const importProject = useAppStore((s) => s.importProject)
  const storageAvailable = useAppStore((s) => s.storageAvailable)

  const fileRef = useRef<HTMLInputElement>(null)
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const handleImportFile = async (file: File) => {
    setImportError(null)
    if (file.size > 5 * 1024 * 1024) {
      setImportError('That file is larger than 5 MB and does not look like a lumadisplay project.')
      return
    }
    setBusy(true)
    try {
      const text = await file.text()
      const result = await importProject(text)
      if (!result.ok) setImportError(result.error ?? 'Could not import that file.')
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not read that file.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="project-list-panel" data-testid="project-list-panel">
      <button className="btn btn-secondary new-project-btn" onClick={() => void newProject()} data-testid="new-project-btn" title="Start a fresh project from Chromatic Current">
        <Plus size={15} /> New project
      </button>

      <div className="project-list" data-testid="project-list">
        {projects.map((p) => {
          const isCurrent = p.id === current?.id
          const enabled = p.recipe.layers.filter((l) => l.enabled).length
          return (
            <div
              key={p.id}
              className={`project-row ${isCurrent ? 'is-current' : ''}`}
              onClick={() => void openProject(p.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  void openProject(p.id)
                }
              }}
              data-project-id={p.id}
              data-project-name={p.name}
            >
              <div className="project-open-icon">
                {isCurrent ? <Layers size={15} /> : <FolderOpen size={15} />}
              </div>
              <div className="project-meta">
                <div className="project-row-name">{p.name}</div>
                <div className="project-row-sub">
                  {timeAgo(p.updatedAt)} · {enabled} layer{enabled === 1 ? '' : 's'}
                  {p.snapshots.length > 0 ? ` · ${p.snapshots.length} snapshot${p.snapshots.length === 1 ? '' : 's'}` : ''}
                </div>
              </div>
              <div className="project-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  className="icon-btn icon-btn-xs"
                  onClick={() => void duplicateProject(p.id)}
                  title="Duplicate project"
                  aria-label={`Duplicate ${p.name}`}
                  data-duplicate-project
                >
                  <Copy size={13} />
                </button>
                {!isCurrent ? (
                  <button
                    className="icon-btn icon-btn-xs"
                    onClick={() => exportProjectJson(p)}
                    title="Back up project as JSON"
                    aria-label={`Back up ${p.name} as JSON`}
                    data-export-project
                  >
                    <Download size={13} />
                  </button>
                ) : null}
                <button
                  className="icon-btn icon-btn-xs danger-hover"
                  onClick={() => setPendingDelete({ id: p.id, name: p.name })}
                  title="Delete project"
                  aria-label={`Delete ${p.name}`}
                  data-delete-project
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <div className="project-footer">
        <div className="project-footer-row">
          <button
            className="btn btn-sm btn-secondary"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            data-testid="import-project-btn"
            title="Import a .lumadisplay.json project backup"
          >
            <Upload size={13} /> Import backup
          </button>
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => current && exportProjectJson(current)}
            data-testid="export-project-btn"
            title="Back up this project as a portable .lumadisplay.json file (not an image)"
          >
            <FileJson size={13} /> Backup JSON
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          data-testid="import-file-input"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void handleImportFile(file)
            e.target.value = ''
          }}
        />
        {importError ? (
          <div className="inline-alert inline-alert-error" role="alert" data-testid="import-error">
            <span>{importError}</span>
          </div>
        ) : null}
        {!storageAvailable ? (
          <p className="library-note">
            Browser storage is unavailable — projects live only in this tab. Export a JSON backup to keep your work.
          </p>
        ) : null}
      </div>

      {pendingDelete ? (
        <Modal
          title="Delete project?"
          subtitle={`"${pendingDelete.name}" and its snapshots will be removed from this browser. This cannot be undone.`}
          size="sm"
          onClose={() => setPendingDelete(null)}
          testId="confirm-delete-modal"
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setPendingDelete(null)}>
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  const target = pendingDelete
                  setPendingDelete(null)
                  void deleteProject(target.id)
                }}
                data-testid="confirm-delete-btn"
              >
                <Trash2 size={14} /> Delete project
              </button>
            </>
          }
        >
          <div className="confirm-body">
            <Camera size={16} />
            <p>Tip: export the project as JSON first if you might want it back.</p>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

export { exportProjectJson }
