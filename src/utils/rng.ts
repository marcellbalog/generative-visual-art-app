// Deterministic seeded randomness helpers. All procedural randomness in the
// app flows through these functions so results are reproducible from a seed.

export function hashString(str: string): number {
  let h = 1779033703 ^ str.length
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class Rng {
  private nextFn: () => number

  constructor(seed: number | string) {
    const s = typeof seed === 'string' ? hashString(seed) : seed >>> 0
    this.nextFn = mulberry32(s)
  }

  next(): number {
    return this.nextFn()
  }

  /** Uniform float in [min, max). */
  range(min: number, max: number): number {
    return min + (max - min) * this.nextFn()
  }

  /** Uniform integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1))
  }

  chance(p: number): boolean {
    return this.nextFn() < p
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.nextFn() * items.length) % items.length]
  }

  /** Approximate standard normal via sum of uniforms, clamped to ±2.5. */
  gaussian(): number {
    const s = this.nextFn() + this.nextFn() + this.nextFn() + this.nextFn() - 2
    return Math.max(-2.5, Math.min(2.5, s * 1.2247))
  }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function roundToStep(value: number, step: number): number {
  if (!step || step <= 0) return value
  const decimals = Math.max(0, Math.min(6, Math.ceil(-Math.log10(step)) + 1))
  return Number((Math.round(value / step) * step).toFixed(decimals))
}

export function randomSeedInt(rng: Rng): number {
  return rng.int(10000, 999999)
}
