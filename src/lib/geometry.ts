import type { EditorObject, Point } from '../types'

export interface Bounds {
  x: number
  y: number
  w: number
  h: number
}

export function emptyBounds(): Bounds {
  return { x: 0, y: 0, w: 0, h: 0 }
}

/** Axis-aligned bounding box of an object in page space (ignoring its own rotation). */
export function objectBounds(o: EditorObject): Bounds {
  switch (o.type) {
    case 'path':
    case 'highlight': {
      if (o.points.length === 0) return emptyBounds()
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity
      for (const p of o.points) {
        if (p.x < minX) minX = p.x
        if (p.y < minY) minY = p.y
        if (p.x > maxX) maxX = p.x
        if (p.y > maxY) maxY = p.y
      }
      const pad = o.width / 2
      return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 }
    }
    case 'rect':
    case 'ellipse':
    case 'image':
    case 'signature':
    case 'cleanup':
      return normalizeRect(o.x, o.y, o.w, o.h)
    case 'line':
    case 'arrow': {
      const x = Math.min(o.x1, o.x2)
      const y = Math.min(o.y1, o.y2)
      return { x, y, w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) }
    }
    case 'text':
      // Height is a rough estimate; refined by the renderer when measured.
      return { x: o.x, y: o.y, w: o.w, h: o.h ?? estimateTextHeight(o.text, o.w, o.fontSize, o.lineHeight) }
  }
}

export function estimateTextHeight(text: string, width: number, fontSize: number, lineHeightRatio = 1.25): number {
  const lineHeight = fontSize * lineHeightRatio
  // crude wrap estimate: ~0.5em per char average
  const charsPerLine = Math.max(1, Math.floor(width / (fontSize * 0.52)))
  const explicitLines = text.split('\n')
  let lines = 0
  for (const l of explicitLines) lines += Math.max(1, Math.ceil(l.length / charsPerLine))
  return Math.max(lineHeight, lines * lineHeight)
}

export function normalizeRect(x: number, y: number, w: number, h: number): Bounds {
  return {
    x: w < 0 ? x + w : x,
    y: h < 0 ? y + h : y,
    w: Math.abs(w),
    h: Math.abs(h),
  }
}

export function boundsCenter(b: Bounds): Point {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 }
}

export function expandBounds(b: Bounds, pad: number): Bounds {
  return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }
}

export function pointInBounds(p: Point, b: Bounds): boolean {
  return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h
}

/** Rotate a point around a center by `deg` degrees (clockwise in screen space). */
export function rotatePoint(p: Point, center: Point, deg: number): Point {
  if (!deg) return p
  const rad = (deg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const dx = p.x - center.x
  const dy = p.y - center.y
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  }
}

/** Distance from point p to the segment ab. */
export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y)
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Hit test that respects the object's own rotation and a slop tolerance (page units). */
export function hitTest(o: EditorObject, p: Point, slop: number): boolean {
  const b = objectBounds(o)
  const c = boundsCenter(b)
  // Inverse-rotate the probe into the object's local (unrotated) frame.
  const lp = o.rotation ? rotatePoint(p, c, -o.rotation) : p

  switch (o.type) {
    case 'path':
    case 'highlight': {
      const tol = slop + o.width / 2
      for (let i = 1; i < o.points.length; i++) {
        if (distToSegment(lp, o.points[i - 1], o.points[i]) <= tol) return true
      }
      if (o.points.length === 1) return Math.hypot(lp.x - o.points[0].x, lp.y - o.points[0].y) <= tol
      return false
    }
    case 'line':
    case 'arrow':
      return distToSegment(lp, { x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }) <= slop + o.width / 2
    case 'rect': {
      const r = normalizeRect(o.x, o.y, o.w, o.h)
      if (o.fill) return pointInBounds(lp, expandBounds(r, slop))
      // outline-only: hit near the border
      const inner = expandBounds(r, -(slop + o.width / 2))
      return pointInBounds(lp, expandBounds(r, slop + o.width / 2)) && !pointInBounds(lp, inner)
    }
    case 'ellipse': {
      const r = normalizeRect(o.x, o.y, o.w, o.h)
      const rx = r.w / 2 + slop
      const ry = r.h / 2 + slop
      if (rx <= 0 || ry <= 0) return false
      const cx = r.x + r.w / 2
      const cy = r.y + r.h / 2
      const v = ((lp.x - cx) / rx) ** 2 + ((lp.y - cy) / ry) ** 2
      if (o.fill) return v <= 1
      const inner = (((lp.x - cx) / (rx - o.width)) ** 2 + ((lp.y - cy) / (ry - o.width)) ** 2)
      return v <= 1 && inner >= 1
    }
    case 'image':
    case 'signature':
    case 'cleanup':
    case 'text':
      return pointInBounds(lp, expandBounds(b, slop))
  }
}

export function unionBounds(list: Bounds[]): Bounds {
  if (list.length === 0) return emptyBounds()
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const b of list) {
    minX = Math.min(minX, b.x)
    minY = Math.min(minY, b.y)
    maxX = Math.max(maxX, b.x + b.w)
    maxY = Math.max(maxY, b.y + b.h)
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

/** Build an SVG path `d` string from a freehand point list (used for crisp PDF export). */
export function pointsToSvgPath(points: Point[]): string {
  if (points.length === 0) return ''
  if (points.length === 1) {
    const p = points[0]
    return `M ${fmt(p.x)} ${fmt(p.y)} L ${fmt(p.x + 0.01)} ${fmt(p.y)}`
  }
  let d = `M ${fmt(points[0].x)} ${fmt(points[0].y)}`
  // Quadratic smoothing through midpoints for a natural ink look.
  for (let i = 1; i < points.length - 1; i++) {
    const mid = {
      x: (points[i].x + points[i + 1].x) / 2,
      y: (points[i].y + points[i + 1].y) / 2,
    }
    d += ` Q ${fmt(points[i].x)} ${fmt(points[i].y)} ${fmt(mid.x)} ${fmt(mid.y)}`
  }
  const last = points[points.length - 1]
  d += ` L ${fmt(last.x)} ${fmt(last.y)}`
  return d
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString()
}

export function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  let h = hex.replace('#', '').trim()
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const num = parseInt(h || '000000', 16)
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  }
}
