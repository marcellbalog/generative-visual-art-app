export interface CuratedPalette {
  id: string
  name: string
  /** Ordered dark → bright. Shaders rely on this ordering for colour ramps. */
  colors: string[]
}

export const CURATED_PALETTES: CuratedPalette[] = [
  {
    id: 'violet-tide',
    name: 'Violet Tide',
    colors: ['#05061A', '#1B1670', '#5B3FE0', '#3FD0E6', '#F6ECFF'],
  },
  {
    id: 'gargantua',
    name: 'Gargantua',
    colors: ['#02030A', '#1A0F33', '#7A2A4E', '#F08A3C', '#FFF1D6'],
  },
  {
    id: 'spectral-glass',
    name: 'Spectral Glass',
    colors: ['#02060C', '#0D2B3E', '#1E7FA6', '#8F7BFF', '#FFF4E0'],
  },
  {
    id: 'prism-noir',
    name: 'Prism Noir',
    colors: ['#05030C', '#33104F', '#D42C7C', '#FF9F45', '#FFF6E3'],
  },
  {
    id: 'quasar-jade',
    name: 'Quasar Jade',
    colors: ['#02070A', '#06303A', '#0E9E8A', '#F2C14E', '#FFF7E0'],
  },
  {
    id: 'festival',
    name: 'Festival',
    colors: ['#050716', '#12355B', '#E0367A', '#FF9E3D', '#FFF6DA'],
  },
  {
    id: 'solar-forge',
    name: 'Solar Forge',
    colors: ['#090203', '#3D0A05', '#B62A0B', '#FF8A1E', '#FFF3B8'],
  },
  {
    id: 'neon-monsoon',
    name: 'Neon Monsoon',
    colors: ['#03030B', '#160A3D', '#FF2E88', '#22D8FF', '#FFF4D6'],
  },
  {
    id: 'abyssal-bloom',
    name: 'Abyssal Bloom',
    colors: ['#010714', '#081B45', '#1D52C9', '#38E0CE', '#FF8FD8'],
  },
  {
    id: 'orrery-brass',
    name: 'Orrery Brass',
    colors: ['#041017', '#0B2B35', '#6B4A24', '#E3A23C', '#FFF2C2'],
  },
  {
    id: 'aetherium',
    name: 'Aetherium',
    colors: ['#04050F', '#132257', '#5A7BD8', '#B7E9FF', '#FFF4E0'],
  },
  {
    id: 'violet-singularity',
    name: 'Violet Singularity',
    colors: ['#04030F', '#10164F', '#2B6BFF', '#D63CFF', '#FFE7A8'],
  },
  {
    id: 'tempest-dusk',
    name: 'Tempest Dusk',
    colors: ['#03060C', '#0F2434', '#3A5D6E', '#F08A3C', '#FFF3D4'],
  },
  {
    id: 'starlight-amber',
    name: 'Starlight Amber',
    colors: ['#03040D', '#141A46', '#3F6BFF', '#FFB454', '#FFF8E7'],
  },
  {
    id: 'comet-aurora',
    name: 'Comet Aurora',
    colors: ['#03030F', '#23105E', '#7048FF', '#22E1FF', '#FFD37A'],
  },
  {
    id: 'polar-dusk',
    name: 'Polar Dusk',
    colors: ['#030A18', '#0D2440', '#27B7A9', '#9FE8FF', '#FFF4E0'],
  },
  {
    id: 'aurora-jade',
    name: 'Aurora Jade',
    colors: ['#03070F', '#072A36', '#17A589', '#86F0C6', '#E9E4FF'],
  },
  {
    id: 'solar-silk',
    name: 'Solar Silk',
    colors: ['#120709', '#451320', '#C2434F', '#F5A65B', '#FFEBCB'],
  },
  {
    id: 'glacier-silk',
    name: 'Glacier Silk',
    colors: ['#030910', '#102C4A', '#2F7FA8', '#9BDCEA', '#F4FBFF'],
  },
  {
    id: 'nebula-rose',
    name: 'Nebula Rose',
    colors: ['#06030F', '#241056', '#7D2EC2', '#E9559F', '#FFD9A6'],
  },
  {
    id: 'caustic-ice',
    name: 'Caustic Ice',
    colors: ['#02070F', '#0A2340', '#1B6E9E', '#6FD6EA', '#F2FDFF'],
  },
  {
    id: 'ember-tide',
    name: 'Ember Tide',
    colors: ['#0C0507', '#3C1220', '#B23E2C', '#F29A4F', '#FFE6B8'],
  },
  {
    id: 'theatre-plum',
    name: 'Theatre Plum',
    colors: ['#0B0512', '#2E0F3F', '#7A2E86', '#E27867', '#FFE0C2'],
  },
  {
    id: 'electric-dawn',
    name: 'Electric Dawn',
    colors: ['#070714', '#1D1059', '#6E3DFF', '#FF6FA8', '#FFD58A'],
  },
  {
    id: 'rose-quartz',
    name: 'Rose Quartz',
    colors: ['#0B070D', '#3A1B3F', '#A34A8A', '#F08C9E', '#FFE3D0'],
  },
  {
    id: 'midnight-gold',
    name: 'Midnight Gold',
    colors: ['#05070F', '#121B3A', '#2C4A7A', '#E2B25C', '#FFF1CC'],
  },
  {
    id: 'mono-ink',
    name: 'Mono Ink',
    colors: ['#06060A', '#1B1D29', '#4E5469', '#B9BFD6', '#FFFFFF'],
  },
]

export const CUSTOM_PALETTE_ID = 'custom'

export function getPaletteById(id: string): CuratedPalette | undefined {
  return CURATED_PALETTES.find((p) => p.id === id)
}

export function getPaletteColors(id: string, fallbackId = 'violet-tide'): string[] {
  return [...(getPaletteById(id) ?? getPaletteById(fallbackId) ?? CURATED_PALETTES[0]).colors]
}

export function paletteOptions(): { label: string; value: string }[] {
  return [
    ...CURATED_PALETTES.map((p) => ({ label: p.name, value: p.id })),
    { label: 'Custom colors', value: CUSTOM_PALETTE_ID },
  ]
}

const HEX_RE = /^#?([0-9a-fA-F]{6})$/

export function normalizeHexColor(input: string, fallback = '#777777'): string {
  const m = HEX_RE.exec(input.trim())
  if (!m) return fallback
  return `#${m[1].toUpperCase()}`
}

export function isValidHexColor(input: string): boolean {
  return HEX_RE.test(input.trim())
}

/** Given a list of palette colours, find the closest curated palette id (or 'custom'). */
export function matchPaletteId(colors: string[]): string {
  const key = colors.map((c) => normalizeHexColor(c)).join(',')
  const found = CURATED_PALETTES.find(
    (p) => p.colors.map((c) => normalizeHexColor(c)).join(',') === key,
  )
  return found ? found.id : CUSTOM_PALETTE_ID
}
