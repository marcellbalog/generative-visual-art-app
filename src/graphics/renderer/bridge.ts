import type { ArtRenderer } from './ArtRenderer'

// Tiny bridge so UI actions (reset interaction, etc.) can reach the live preview
// renderer without putting GPU objects into React state or the Zustand store.
let activeRenderer: ArtRenderer | null = null

export function registerActiveRenderer(renderer: ArtRenderer | null) {
  activeRenderer = renderer
}

export function getActiveRenderer(): ArtRenderer | null {
  return activeRenderer
}

export function resetActiveInteraction() {
  activeRenderer?.resetInteraction()
}
