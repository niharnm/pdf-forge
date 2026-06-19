// A tiny block-flow typesetter that paints rich-ish text onto page-sized
// canvases. It powers TXT / Markdown / DOCX import by turning a normalized
// block stream into one or more rendered page bitmaps.

export interface Block {
  type: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'code' | 'quote' | 'hr'
  text: string
  bold?: boolean
  italic?: boolean
  ordered?: boolean
  index?: number
}

export interface LaidOutPage {
  dataUrl: string
  width: number // points
  height: number // points
}

const PAGE_W = 612
const PAGE_H = 792
const MARGIN = 64
const SCALE = 2 // render at 2x for crisp text

interface Style {
  size: number
  weight: string
  italic: boolean
  color: string
  gapBefore: number
  gapAfter: number
  mono?: boolean
  bullet?: boolean
}

function styleFor(b: Block): Style {
  switch (b.type) {
    case 'h1':
      return { size: 28, weight: '700', italic: false, color: '#0b0b0f', gapBefore: 18, gapAfter: 8 }
    case 'h2':
      return { size: 22, weight: '700', italic: false, color: '#0b0b0f', gapBefore: 14, gapAfter: 6 }
    case 'h3':
      return { size: 18, weight: '600', italic: false, color: '#15151c', gapBefore: 10, gapAfter: 4 }
    case 'li':
      return { size: 14, weight: '400', italic: false, color: '#1d1d27', gapBefore: 2, gapAfter: 2, bullet: true }
    case 'code':
      return { size: 13, weight: '400', italic: false, color: '#0b0b0f', gapBefore: 6, gapAfter: 6, mono: true }
    case 'quote':
      return { size: 15, weight: '400', italic: true, color: '#3a3a48', gapBefore: 6, gapAfter: 6 }
    case 'hr':
      return { size: 0, weight: '400', italic: false, color: '#888', gapBefore: 10, gapAfter: 10 }
    default:
      return { size: 14, weight: '400', italic: false, color: '#1d1d27', gapBefore: 4, gapAfter: 6 }
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  for (const rawLine of text.split('\n')) {
    const words = rawLine.split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      lines.push('')
      continue
    }
    let line = ''
    for (const word of words) {
      const test = line ? line + ' ' + word : word
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line)
        line = word
      } else {
        line = test
      }
    }
    if (line) lines.push(line)
  }
  return lines
}

/** Render a block stream into one or more page bitmaps. */
export function renderBlocksToPages(blocks: Block[]): LaidOutPage[] {
  const pages: LaidOutPage[] = []
  const cw = PAGE_W * SCALE
  const ch = PAGE_H * SCALE
  const margin = MARGIN * SCALE
  const contentW = cw - margin * 2

  let canvas = newCanvas(cw, ch)
  let ctx = canvas.getContext('2d')!
  let y = margin

  const flush = () => {
    pages.push({ dataUrl: canvas.toDataURL('image/jpeg', 0.92), width: PAGE_W, height: PAGE_H })
  }
  const newPage = () => {
    flush()
    canvas = newCanvas(cw, ch)
    ctx = canvas.getContext('2d')!
    y = margin
  }

  const ensure = (h: number) => {
    if (y + h > ch - margin) newPage()
  }

  for (const block of blocks) {
    const st = styleFor(block)
    y += st.gapBefore * SCALE

    if (block.type === 'hr') {
      ensure(2 * SCALE)
      ctx.strokeStyle = '#c8c8d0'
      ctx.lineWidth = SCALE
      ctx.beginPath()
      ctx.moveTo(margin, y)
      ctx.lineTo(cw - margin, y)
      ctx.stroke()
      y += st.gapAfter * SCALE
      continue
    }

    const fontPx = st.size * SCALE
    const fam = st.mono ? 'ui-monospace, Menlo, monospace' : 'Inter, system-ui, Arial, sans-serif'
    const italic = st.italic || block.italic ? 'italic ' : ''
    const weight = block.bold ? '700' : st.weight
    ctx.font = `${italic}${weight} ${fontPx}px ${fam}`
    ctx.textBaseline = 'top'
    ctx.fillStyle = st.color

    const bulletIndent = st.bullet ? 22 * SCALE : 0
    const codeIndent = st.mono ? 12 * SCALE : 0
    const indent = bulletIndent + codeIndent
    const lineHeight = fontPx * 1.4
    const lines = wrap(ctx, block.text, contentW - indent)

    // code background
    if (st.mono) {
      const blockH = lines.length * lineHeight + 8 * SCALE
      ensure(lineHeight)
      ctx.fillStyle = '#f1f1f4'
      ctx.fillRect(margin, y - 2 * SCALE, contentW, blockH)
      ctx.fillStyle = st.color
    }
    if (block.type === 'quote') {
      ctx.fillStyle = '#d8d8e0'
      ctx.fillRect(margin, y, 3 * SCALE, lines.length * lineHeight)
      ctx.fillStyle = st.color
    }

    lines.forEach((ln, i) => {
      ensure(lineHeight)
      const x = margin + indent + (block.type === 'quote' ? 12 * SCALE : 0)
      if (st.bullet && i === 0) {
        ctx.fillStyle = st.color
        if (block.ordered) {
          ctx.fillText(`${block.index ?? 1}.`, margin + 4 * SCALE, y)
        } else {
          ctx.beginPath()
          ctx.arc(margin + 9 * SCALE, y + fontPx * 0.5, 2.2 * SCALE, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.fillText(ln, x, y)
      y += lineHeight
    })
    y += st.gapAfter * SCALE
  }

  flush()
  return pages
}

function newCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  return c
}

// ── Source → Block normalizers ────────────────────────────────────────────────

export function textToBlocks(text: string): Block[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((para) => ({ type: 'p' as const, text: para.trim() }))
    .filter((b) => b.text.length > 0)
}

/** Walk mammoth/standard HTML into the block stream. */
export function htmlToBlocks(html: string): Block[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const blocks: Block[] = []
  const walk = (el: Element) => {
    for (const node of Array.from(el.children)) {
      const tag = node.tagName.toLowerCase()
      const text = (node.textContent || '').trim()
      switch (tag) {
        case 'h1':
          blocks.push({ type: 'h1', text })
          break
        case 'h2':
          blocks.push({ type: 'h2', text })
          break
        case 'h3':
        case 'h4':
        case 'h5':
        case 'h6':
          blocks.push({ type: 'h3', text })
          break
        case 'p':
          if (text) blocks.push({ type: 'p', text })
          break
        case 'blockquote':
          if (text) blocks.push({ type: 'quote', text })
          break
        case 'pre':
          if (text) blocks.push({ type: 'code', text })
          break
        case 'hr':
          blocks.push({ type: 'hr', text: '' })
          break
        case 'ul':
        case 'ol': {
          let i = 1
          for (const li of Array.from(node.children)) {
            const t = (li.textContent || '').trim()
            if (t) blocks.push({ type: 'li', text: t, ordered: tag === 'ol', index: i++ })
          }
          break
        }
        default:
          if (node.children.length) walk(node)
          else if (text) blocks.push({ type: 'p', text })
      }
    }
  }
  walk(doc.body)
  return blocks.length ? blocks : [{ type: 'p', text: doc.body.textContent || '' }]
}
