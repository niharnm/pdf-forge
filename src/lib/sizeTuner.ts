// Auto target-size search. Given a `measure(scale, quality) → bytes` probe, find
// the highest-fidelity (scale, quality) pair whose output still fits under a byte
// ceiling. Output size increases monotonically along the blended parameter `t`,
// so a binary search over t converges in a handful of probes.

export interface TuneOpts {
  minScale: number
  maxScale: number
  minQuality: number
  maxQuality: number
  maxIterations: number
  /** Stop early once within this fraction below target (e.g. 0.04 = within 4%). */
  tolerance: number
}

export const DEFAULT_TUNE: TuneOpts = {
  minScale: 0.3,
  maxScale: 2.0,
  minQuality: 0.4,
  maxQuality: 0.92,
  maxIterations: 8,
  tolerance: 0.04,
}

export interface TuneParams {
  scale: number
  quality: number
}

export interface TuneResult extends TuneParams {
  bytes: number
  iterations: number
  hitTarget: boolean
}

/** Map a blended position t∈[0,1] to concrete (scale, quality). Monotonic in t. */
export function paramAt(t: number, opts: TuneOpts): TuneParams {
  const c = Math.max(0, Math.min(1, t))
  return {
    scale: lerp(opts.minScale, opts.maxScale, c),
    quality: lerp(opts.minQuality, opts.maxQuality, c),
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export async function tuneToTarget(
  measure: (scale: number, quality: number) => Promise<number>,
  targetBytes: number,
  opts: TuneOpts = DEFAULT_TUNE,
): Promise<TuneResult> {
  let iterations = 0
  const probe = async (t: number) => {
    const p = paramAt(t, opts)
    iterations++
    const bytes = await measure(p.scale, p.quality)
    return { ...p, bytes }
  }

  // 1) Best possible quality already fits → take it.
  const top = await probe(1)
  if (top.bytes <= targetBytes) {
    return { ...top, iterations, hitTarget: true }
  }

  // 2) Even the smallest setting overflows → return smallest, flag miss.
  const bottom = await probe(0)
  if (bottom.bytes > targetBytes) {
    return { ...bottom, iterations, hitTarget: false }
  }

  // 3) Binary search for the largest feasible t.
  let lo = 0
  let hi = 1
  let best = bottom
  while (iterations < opts.maxIterations) {
    const mid = (lo + hi) / 2
    const r = await probe(mid)
    if (r.bytes <= targetBytes) {
      best = r
      // Close enough below the ceiling? stop.
      if (r.bytes >= targetBytes * (1 - opts.tolerance)) break
      lo = mid
    } else {
      hi = mid
    }
  }
  return { ...best, iterations, hitTarget: best.bytes <= targetBytes }
}

/** Human-readable byte size. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function parseSize(input: string): number | null {
  const m = input.trim().match(/^([\d.]+)\s*(b|kb|mb|gb)?$/i)
  if (!m) return null
  const n = parseFloat(m[1])
  if (!isFinite(n)) return null
  const unit = (m[2] || 'mb').toLowerCase()
  const mult = unit === 'b' ? 1 : unit === 'kb' ? 1024 : unit === 'gb' ? 1024 ** 3 : 1024 ** 2
  return Math.round(n * mult)
}
