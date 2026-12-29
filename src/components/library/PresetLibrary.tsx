import { useMemo, useState } from 'react'
import { Search, Star, X } from 'lucide-react'
import { useAppStore } from '../../state/store'
import { PRESETS, PRESET_CATEGORIES } from '../../effects/registry'
import { usePresetThumbnail } from '../../features/presets/thumbnails'
import type { PresetDefinition } from '../../types'

function PresetCard({ preset, active }: { preset: PresetDefinition; active: boolean }) {
  const selectPreset = useAppStore((s) => s.selectPreset)
  const toggleFavorite = useAppStore((s) => s.toggleFavorite)
  const isFav = useAppStore((s) => s.ui.favorites.includes(preset.id))
  const thumb = usePresetThumbnail(preset.id)

  return (
    <div
      className={`preset-card ${active ? 'is-active' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => selectPreset(preset.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          selectPreset(preset.id)
        }
      }}
      title={preset.description}
      aria-label={`Load preset ${preset.name}`}
      aria-pressed={active}
      data-testid={`preset-card-${preset.id}`}
      data-preset-id={preset.id}
    >
      <div className={`preset-thumb ${thumb ? '' : 'is-loading'}`}>
        {thumb ? (
          <img src={thumb} alt={`${preset.name} artwork preview`} draggable={false} />
        ) : (
          <div className="preset-thumb-placeholder">
            <span className="shimmer" />
            <span className="preset-thumb-cat">{preset.category}</span>
          </div>
        )}
        <button
          className={`preset-fav ${isFav ? 'is-fav' : ''}`}
          onClick={(e) => {
            e.stopPropagation()
            toggleFavorite(preset.id)
          }}
          title={isFav ? 'Remove from favourites' : 'Add to favourites'}
          aria-label={isFav ? `Remove ${preset.name} from favourites` : `Add ${preset.name} to favourites`}
          aria-pressed={isFav}
          data-favorite={preset.id}
        >
          <Star size={13} fill={isFav ? 'currentColor' : 'none'} />
        </button>
        <span className="preset-cat-chip">{preset.category}</span>
        {active ? <span className="preset-active-chip">Live</span> : null}
      </div>
      <div className="preset-info">
        <div className="preset-name-row">
          <span className="preset-name">{preset.name}</span>
        </div>
        <p className="preset-desc">{preset.description}</p>
      </div>
    </div>
  )
}

export function PresetLibrary() {
  const recipe = useAppStore((s) => s.project?.recipe ?? null)
  const search = useAppStore((s) => s.ui.presetSearch)
  const category = useAppStore((s) => s.ui.presetCategory)
  const favorites = useAppStore((s) => s.ui.favorites)
  const setUI = useAppStore((s) => s.setUI)
  const [favOnly, setFavOnly] = useState(false)

  const q = search.trim().toLowerCase()
  const activeId = recipe?.basePresetId ?? (recipe && recipe.layers.length === 1 ? recipe.layers[0].presetId : null)

  const filtered = useMemo(() => {
    return PRESETS.filter((p) => {
      if (category !== 'All' && p.category !== category) return false
      if (favOnly && !favorites.includes(p.id)) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.system.toLowerCase().includes(q)
      )
    })
  }, [category, favOnly, favorites, q])

  const isFiltering = q.length > 0 || category !== 'All' || favOnly
  const favList = filtered.filter((p) => favorites.includes(p.id))
  const rest = isFiltering ? filtered : filtered.filter((p) => !favorites.includes(p.id))

  return (
    <div className="preset-library" data-testid="preset-library">
      <div className="search-box">
        <Search size={14} className="search-icon" />
        <input
          type="search"
          placeholder="Search presets…"
          value={search}
          onChange={(e) => setUI({ presetSearch: e.target.value })}
          aria-label="Search presets"
          data-testid="preset-search"
        />
        {search ? (
          <button className="search-clear" onClick={() => setUI({ presetSearch: '' })} aria-label="Clear search">
            <X size={12} />
          </button>
        ) : null}
      </div>

      <div className="category-chips" role="group" aria-label="Preset categories">
        {PRESET_CATEGORIES.map((cat) => (
          <button
            key={cat}
            className={`chip ${category === cat && !favOnly ? 'is-active' : ''}`}
            onClick={() => {
              setFavOnly(false)
              setUI({ presetCategory: cat })
            }}
            data-category={cat}
          >
            {cat}
          </button>
        ))}
        <button
          className={`chip chip-fav ${favOnly ? 'is-active' : ''}`}
          onClick={() => setFavOnly((v) => !v)}
          title="Show favourites only"
          aria-pressed={favOnly}
          data-testid="favorites-filter"
        >
          <Star size={11} fill={favOnly ? 'currentColor' : 'none'} /> {favorites.length}
        </button>
      </div>

      <div className="preset-list" data-testid="preset-list">
        {filtered.length === 0 ? (
          <div className="panel-empty">
            <Search size={18} />
            <p>No presets match your filters.</p>
            <button
              className="btn btn-sm btn-secondary"
              onClick={() => {
                setFavOnly(false)
                setUI({ presetSearch: '', presetCategory: 'All' })
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            {!isFiltering && favList.length > 0 ? (
              <>
                <div className="preset-group-label">
                  <Star size={11} /> Favourites
                </div>
                {favList.map((p) => (
                  <PresetCard key={p.id} preset={p} active={activeId === p.id} />
                ))}
                <div className="preset-group-label">All presets</div>
              </>
            ) : null}
            {rest.map((p) => (
              <PresetCard key={p.id} preset={p} active={activeId === p.id} />
            ))}
          </>
        )}
      </div>

      <p className="library-note">
        Choosing a preset loads its full recipe, seed and layers into this project. Undo is always available.
      </p>
    </div>
  )
}

export { PRESETS }
