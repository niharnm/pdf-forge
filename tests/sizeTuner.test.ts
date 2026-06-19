import { describe, expect, it } from 'vitest'
import {
  DEFAULT_TUNE,
  formatBytes,
  paramAt,
  parseSize,
  tuneToTarget,
} from '../src/lib/sizeTuner'

describe('paramAt', () => {
  it('maps endpoints to min/max', () => {
    const lo = paramAt(0, DEFAULT_TUNE)
    const hi = paramAt(1, DEFAULT_TUNE)
    expect(lo.scale).toBeCloseTo(DEFAULT_TUNE.minScale)
    expect(lo.quality).toBeCloseTo(DEFAULT_TUNE.minQuality)
    expect(hi.scale).toBeCloseTo(DEFAULT_TUNE.maxScale)
    expect(hi.quality).toBeCloseTo(DEFAULT_TUNE.maxQuality)
  })
  it('is monotonic in t', () => {
    const a = paramAt(0.25, DEFAULT_TUNE)
    const b = paramAt(0.75, DEFAULT_TUNE)
    expect(b.scale).toBeGreaterThan(a.scale)
    expect(b.quality).toBeGreaterThan(a.quality)
  })
  it('clamps out-of-range t', () => {
    expect(paramAt(-5, DEFAULT_TUNE).scale).toBeCloseTo(DEFAULT_TUNE.minScale)
    expect(paramAt(5, DEFAULT_TUNE).scale).toBeCloseTo(DEFAULT_TUNE.maxScale)
  })
})

// A deterministic stand-in for "render and measure bytes": grows with scale² and quality.
const synthMeasure = (base: number) => (scale: number, quality: number) =>
  Promise.resolve(Math.round(base * scale * scale * quality))

describe('tuneToTarget', () => {
  it('takes max quality when it already fits', async () => {
    const r = await tuneToTarget(synthMeasure(1_000_000), 100 * 1024 * 1024)
    expect(r.hitTarget).toBe(true)
    expect(r.scale).toBeCloseTo(DEFAULT_TUNE.maxScale)
    expect(r.iterations).toBe(1)
  })

  it('finds params under the ceiling for a mid target', async () => {
    const target = 2_000_000
    const r = await tuneToTarget(synthMeasure(1_000_000), target)
    expect(r.bytes).toBeLessThanOrEqual(target)
    expect(r.hitTarget).toBe(true)
    // should not just collapse to the floor
    expect(r.scale).toBeGreaterThan(DEFAULT_TUNE.minScale)
  })

  it('flags failure when even the floor overflows', async () => {
    const r = await tuneToTarget(synthMeasure(1_000_000), 1000)
    expect(r.hitTarget).toBe(false)
    expect(r.scale).toBeCloseTo(DEFAULT_TUNE.minScale)
  })

  it('respects the iteration budget', async () => {
    const r = await tuneToTarget(synthMeasure(1_000_000), 1_500_000)
    expect(r.iterations).toBeLessThanOrEqual(DEFAULT_TUNE.maxIterations)
  })
})

describe('parseSize', () => {
  it('defaults bare numbers to MB', () => {
    expect(parseSize('7')).toBe(7 * 1024 * 1024)
  })
  it('parses units', () => {
    expect(parseSize('500kb')).toBe(500 * 1024)
    expect(parseSize('1.5 MB')).toBe(Math.round(1.5 * 1024 * 1024))
    expect(parseSize('2048 b')).toBe(2048)
  })
  it('rejects garbage', () => {
    expect(parseSize('abc')).toBeNull()
    expect(parseSize('')).toBeNull()
  })
})

describe('formatBytes', () => {
  it('formats across magnitudes', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(7 * 1024 * 1024)).toBe('7.00 MB')
  })
})
