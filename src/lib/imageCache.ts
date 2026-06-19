// Decoded-image cache so the same data URL isn't re-decoded on every repaint.
import { loadImage } from './importers'

const cache = new Map<string, HTMLImageElement>()
const pending = new Map<string, Promise<HTMLImageElement>>()

export function getImage(src: string): HTMLImageElement | undefined {
  return cache.get(src)
}

export function preloadImage(src: string): Promise<HTMLImageElement> {
  if (cache.has(src)) return Promise.resolve(cache.get(src)!)
  if (pending.has(src)) return pending.get(src)!
  const p = loadImage(src).then((img) => {
    cache.set(src, img)
    pending.delete(src)
    return img
  })
  pending.set(src, p)
  return p
}

export async function preloadAll(srcs: (string | null | undefined)[]): Promise<void> {
  await Promise.all(srcs.filter((s): s is string => !!s).map((s) => preloadImage(s).catch(() => undefined)))
}
