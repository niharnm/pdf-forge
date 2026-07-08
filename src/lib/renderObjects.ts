// Canvas rendering for editor objects. Shared by the on-screen editor and the
// raster exporter so what you see is exactly what you export.
import type { EditorObject, TextObject } from '../types'
import { boundsCenter, normalizeRect, objectBounds } from './geometry'
import { getImage } from './imageCache'

/**
 * Draw one object onto a 2D context.
 * `scale` = device pixels per page-point. The context origin is the page's
 * top-left corner (y-down), so callers translate/clip the page first.
 */
export function drawObject(ctx: CanvasRenderingContext2D, o: EditorObject, scale: number): void {
  ctx.save()
  ctx.globalAlpha = o.opacity

  if (o.rotation) {
    const c = boundsCenter(objectBounds(o))
    ctx.translate(c.x * scale, c.y * scale)
    ctx.rotate((o.rotation * Math.PI) / 180)
    ctx.translate(-c.x * scale, -c.y * scale)
  }

  switch (o.type) {
    case 'path': {
      strokePolyline(ctx, o.points, o.stroke, o.width * scale, scale)
      break
    }
    case 'highlight': {
      const prev = ctx.globalCompositeOperation
      ctx.globalCompositeOperation = 'multiply'
      strokePolyline(ctx, o.points, o.stroke, o.width * scale, scale, 'round')
      ctx.globalCompositeOperation = prev
      break
    }
    case 'rect': {
      const r = normalizeRect(o.x, o.y, o.w, o.h)
      if (o.fill) {
        ctx.fillStyle = o.fill
        ctx.fillRect(r.x * scale, r.y * scale, r.w * scale, r.h * scale)
      }
      if (o.width > 0) {
        ctx.strokeStyle = o.stroke
        ctx.lineWidth = o.width * scale
        ctx.strokeRect(r.x * scale, r.y * scale, r.w * scale, r.h * scale)
      }
      break
    }
    case 'cleanup': {
      const r = normalizeRect(o.x, o.y, o.w, o.h)
      ctx.fillStyle = o.fill
      ctx.fillRect(r.x * scale, r.y * scale, r.w * scale, r.h * scale)
      break
    }
    case 'ellipse': {
      const r = normalizeRect(o.x, o.y, o.w, o.h)
      ctx.beginPath()
      ctx.ellipse(
        (r.x + r.w / 2) * scale,
        (r.y + r.h / 2) * scale,
        (r.w / 2) * scale,
        (r.h / 2) * scale,
        0,
        0,
        Math.PI * 2,
      )
      if (o.fill) {
        ctx.fillStyle = o.fill
        ctx.fill()
      }
      if (o.width > 0) {
        ctx.strokeStyle = o.stroke
        ctx.lineWidth = o.width * scale
        ctx.stroke()
      }
      break
    }
    case 'line':
    case 'arrow': {
      ctx.strokeStyle = o.stroke
      ctx.fillStyle = o.stroke
      ctx.lineWidth = o.width * scale
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(o.x1 * scale, o.y1 * scale)
      ctx.lineTo(o.x2 * scale, o.y2 * scale)
      ctx.stroke()
      if (o.type === 'arrow') {
        drawArrowHead(ctx, o.x1 * scale, o.y1 * scale, o.x2 * scale, o.y2 * scale, o.width * scale)
      }
      break
    }
    case 'image': {
      const img = getImage(o.src)
      const r = normalizeRect(o.x, o.y, o.w, o.h)
      if (img) {
        ctx.drawImage(img, r.x * scale, r.y * scale, r.w * scale, r.h * scale)
      } else {
        ctx.fillStyle = 'rgba(120,120,140,0.2)'
        ctx.fillRect(r.x * scale, r.y * scale, r.w * scale, r.h * scale)
      }
      break
    }
    case 'signature': {
      const img = getImage(o.src)
      const r = normalizeRect(o.x, o.y, o.w, o.h)
      if (img) {
        ctx.drawImage(img, r.x * scale, r.y * scale, r.w * scale, r.h * scale)
      } else {
        ctx.strokeStyle = 'rgba(255,107,61,0.5)'
        ctx.lineWidth = Math.max(1, scale)
        ctx.strokeRect(r.x * scale, r.y * scale, r.w * scale, r.h * scale)
      }
      break
    }
    case 'text': {
      drawText(ctx, o, scale)
      break
    }
  }

  ctx.restore()
}

function strokePolyline(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  color: string,
  lineWidth: number,
  scale: number,
  cap: CanvasLineCap = 'round',
): void {
  if (pts.length === 0) return
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineJoin = 'round'
  ctx.lineCap = cap
  if (pts.length === 1) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(pts[0].x * scale, pts[0].y * scale, lineWidth / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  ctx.beginPath()
  ctx.moveTo(pts[0].x * scale, pts[0].y * scale)
  for (let i = 1; i < pts.length - 1; i++) {
    const mid = {
      x: ((pts[i].x + pts[i + 1].x) / 2) * scale,
      y: ((pts[i].y + pts[i + 1].y) / 2) * scale,
    }
    ctx.quadraticCurveTo(pts[i].x * scale, pts[i].y * scale, mid.x, mid.y)
  }
  const last = pts[pts.length - 1]
  ctx.lineTo(last.x * scale, last.y * scale)
  ctx.stroke()
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w: number,
): void {
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const len = Math.max(8, w * 3.2)
  const a = Math.PI / 7
  ctx.beginPath()
  ctx.moveTo(x2, y2)
  ctx.lineTo(x2 - len * Math.cos(angle - a), y2 - len * Math.sin(angle - a))
  ctx.lineTo(x2 - len * Math.cos(angle + a), y2 - len * Math.sin(angle + a))
  ctx.closePath()
  ctx.fill()
}

export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const out: string[] = []
  for (const raw of text.split('\n')) {
    const words = raw.split(' ')
    let line = ''
    for (const word of words) {
      const test = line ? line + ' ' + word : word
      if (ctx.measureText(test).width > maxWidth && line) {
        out.push(line)
        line = word
      } else {
        line = test
      }
    }
    out.push(line)
  }
  return out
}

function drawText(ctx: CanvasRenderingContext2D, o: TextObject, scale: number): void {
  const fontPx = o.fontSize * scale
  const style = `${o.italic ? 'italic ' : ''}${o.bold ? '700' : '400'} ${fontPx}px Inter, system-ui, Arial, sans-serif`
  ctx.font = style
  ctx.textBaseline = 'top'
  ctx.fillStyle = o.color
  const maxW = o.w * scale
  const lines = wrapText(ctx, o.text || '', maxW)
  const lineHeight = fontPx * (o.lineHeight ?? 1.25)
  let y = o.y * scale
  for (const ln of lines) {
    let x = o.x * scale
    if (o.align !== 'left') {
      const width = ctx.measureText(ln).width
      x += o.align === 'center' ? (maxW - width) / 2 : maxW - width
    }
    ctx.fillText(ln, x, y)
    y += lineHeight
  }
}
