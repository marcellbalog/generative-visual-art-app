import { describe, expect, it } from 'vitest'
import { clockTime, formatNumber, formatTimeCode } from '../src/utils/format'
import { slugify } from '../src/utils/id'
import { normalizeHexColor, matchPaletteId, getPaletteColors } from '../src/effects/palettes'
import { Rng, clamp, hashString, mulberry32, roundToStep } from '../src/utils/rng'

describe('formatNumber', () => {
  it('never strips significant trailing zeros from integers', () => {
    expect(formatNumber(10, 1)).toBe('10')
    expect(formatNumber(20, 0.5)).toBe('20')
    expect(formatNumber(100, 1)).toBe('100')
    expect(formatNumber(0, 1)).toBe('0')
  })
  it('trims only fractional trailing zeros', () => {
    expect(formatNumber(1.5, 0.01)).toBe('1.5')
    expect(formatNumber(1.25, 0.01)).toBe('1.25')
    expect(formatNumber(0.055, 0.005)).toBe('0.055')
    expect(formatNumber(0.1, 0.01)).toBe('0.1')
    expect(formatNumber(1.234, 0.01)).toBe('1.23')
    expect(formatNumber(2, 0.05)).toBe('2')
  })
})

describe('time formatting', () => {
  it('formats elapsed / loop time codes', () => {
    expect(formatTimeCode(0)).toBe('0:00.0')
    expect(formatTimeCode(4.2)).toBe('0:04.2')
    expect(formatTimeCode(12)).toBe('0:12.0')
    expect(formatTimeCode(63.45)).toBe('1:03.5')
  })
  it('renders clockTime for valid ISO timestamps only', () => {
    expect(clockTime(null)).toBe('')
    expect(clockTime('not-a-date')).toBe('')
    expect(clockTime('2026-01-01T12:30:00.000Z')).toMatch(/\d/)
  })
})

describe('seeded rng', () => {
  it('mulberry32 is deterministic and in [0,1)', () => {
    const a = mulberry32(123)
    const b = mulberry32(123)
    for (let i = 0; i < 20; i++) {
      const x = a()
      expect(x).toBe(b())
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
    expect(hashString('lumadisplay')).toBe(hashString('lumadisplay'))
    expect(hashString('lumadisplay')).not.toBe(hashString('lumadisplayE'))
  })
  it('Rng ranges, picks and gaussian stay bounded', () => {
    const rng = new Rng('seed')
    for (let i = 0; i < 50; i++) {
      const g = rng.gaussian()
      expect(g).toBeGreaterThanOrEqual(-2.5)
      expect(g).toBeLessThanOrEqual(2.5)
      const v = rng.range(2, 5)
      expect(v).toBeGreaterThanOrEqual(2)
      expect(v).toBeLessThan(5)
      const n = rng.int(3, 4)
      expect([3, 4]).toContain(n)
    }
    expect(rng.pick([7])).toBe(7)
  })
  it('clamp and roundToStep behave predictably', () => {
    expect(clamp(5, 0, 3)).toBe(3)
    expect(roundToStep(0.1234, 0.01)).toBe(0.12)
    expect(roundToStep(7.4, 1)).toBe(7)
  })
})

describe('palette helpers', () => {
  it('normalises hex colours and matches curated palettes', () => {
    expect(normalizeHexColor('abc123')).toBe('#ABC123')
    expect(normalizeHexColor('#abc123')).toBe('#ABC123')
    expect(normalizeHexColor('nope', '#111111')).toBe('#111111')
    expect(matchPaletteId(getPaletteColors('violet-tide'))).toBe('violet-tide')
    expect(matchPaletteId(['#000000', '#ffffff'])).toBe('custom')
  })
  it('slugify produces safe filenames', () => {
    expect(slugify('Chromatic Current — Studio Debut')).toBe('chromatic-current-studio-debut')
    expect(slugify('   ')).toBe('untitled')
  })
})
