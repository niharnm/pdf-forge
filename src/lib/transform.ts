import type { EditorObject } from '../types'
import type { Bounds } from './geometry'

/** Return a copy of `o` translated by (dx, dy) page-points. */
export function translateObject(o: EditorObject, dx: number, dy: number): EditorObject {
  switch (o.type) {
    case 'path':
    case 'highlight':
      return { ...o, points: o.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) }
    case 'line':
    case 'arrow':
      return { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy }
    default:
      return { ...o, x: (o as any).x + dx, y: (o as any).y + dy } as EditorObject
  }
}

/** Scale/move an object so its old bounding box maps onto a new one. */
export function resizeObject(o: EditorObject, oldB: Bounds, newB: Bounds): EditorObject {
  const sx = oldB.w === 0 ? 1 : newB.w / oldB.w
  const sy = oldB.h === 0 ? 1 : newB.h / oldB.h
  const mapX = (x: number) => newB.x + (x - oldB.x) * sx
  const mapY = (y: number) => newB.y + (y - oldB.y) * sy

  switch (o.type) {
    case 'path':
    case 'highlight':
      return {
        ...o,
        points: o.points.map((p) => ({ x: mapX(p.x), y: mapY(p.y) })),
        width: Math.max(0.5, o.width * ((sx + sy) / 2)),
      }
    case 'line':
    case 'arrow':
      return { ...o, x1: mapX(o.x1), y1: mapY(o.y1), x2: mapX(o.x2), y2: mapY(o.y2) }
    case 'rect':
    case 'ellipse':
    case 'image':
    case 'signature':
    case 'cleanup': {
      const x = mapX(o.x)
      const y = mapY(o.y)
      return { ...o, x, y, w: o.w * sx, h: o.h * sy }
    }
    case 'text':
      return {
        ...o,
        x: mapX(o.x),
        y: mapY(o.y),
        w: Math.max(12, o.w * sx),
        fontSize: Math.max(4, o.fontSize * sy),
      }
  }
}
