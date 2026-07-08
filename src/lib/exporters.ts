import { PDFDocument } from 'pdf-lib'
import JSZip from 'jszip'
import type {
  EditorObject,
  ExportOptions,
  ExportResult,
  PageModel,
} from '../types'
import { drawObject } from './renderObjects'
import { preloadAll, preloadImage } from './imageCache'
import { getSourceBytes, getSourceDoc } from './sources'
import { extractPdfText } from './pdfjs'
import { tuneToTarget, DEFAULT_TUNE } from './sizeTuner'

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
}

const KNOWN_EXPORT_EXTENSIONS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'webp', 'svg', 'txt', 'zip'])
const ILLEGAL_FILE_NAME_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g

export interface ExportInput {
  pages: PageModel[]
  objects: EditorObject[]
  fileName: string
  current: number
}

export function stripKnownExportExtension(name: string): string {
  const trimmed = name.trim()
  const match = trimmed.match(/^(.*)\.([^.]+)$/)
  if (!match) return trimmed
  return KNOWN_EXPORT_EXTENSIONS.has(match[2].toLowerCase()) ? match[1] : trimmed
}

export function sanitizeFileNameBase(name: string, fallback = 'pdf-forge'): string {
  const stripped = stripKnownExportExtension(name)
  const cleaned = stripped
    .replace(ILLEGAL_FILE_NAME_CHARS, '-')
    .replace(/\s+/g, ' ')
    .replace(/[-.\s]+$/g, '')
    .trim()
  return cleaned || fallback
}

export function previewExportFileName(
  rawBaseName: string,
  opts: Pick<ExportOptions, 'format' | 'zip' | 'pageRange' | 'customRange'>,
  totalPages: number,
  currentPage: number,
): string {
  const base = sanitizeFileNameBase(rawBaseName)
  const indices = resolvePageIndices(opts, totalPages, currentPage)
  const producesMultipleFiles =
    indices.length > 1 && ['png', 'jpg', 'webp', 'svg'].includes(opts.format)
  const ext = opts.zip || producesMultipleFiles ? 'zip' : opts.format
  return `${base}.${ext}`
}

export function resolvePageIndices(
  opts: Pick<ExportOptions, 'pageRange' | 'customRange'>,
  total: number,
  current: number,
): number[] {
  if (opts.pageRange === 'current') return [current]
  if (opts.pageRange === 'all') return Array.from({ length: total }, (_, i) => i)
  return parseRange(opts.customRange, total)
}

export function parseRange(spec: string, total: number): number[] {
  const out = new Set<number>()
  for (const part of spec.split(',')) {
    const seg = part.trim()
    if (!seg) continue
    const range = seg.match(/^(\d+)\s*-\s*(\d+)$/)
    if (range) {
      let a = parseInt(range[1], 10)
      let b = parseInt(range[2], 10)
      if (a > b) [a, b] = [b, a]
      for (let i = a; i <= b; i++) if (i >= 1 && i <= total) out.add(i - 1)
    } else {
      const n = parseInt(seg, 10)
      if (n >= 1 && n <= total) out.add(n - 1)
    }
  }
  return [...out].sort((x, y) => x - y)
}

// ── Page compositing ──────────────────────────────────────────────────────────

function pointSize(page: PageModel): { w: number; h: number } {
  const rotated = page.rotation === 90 || page.rotation === 270
  return rotated ? { w: page.height, h: page.width } : { w: page.width, h: page.height }
}

/** Render one page (background + its annotations) to a canvas at `scale` px/pt. */
async function composePage(
  page: PageModel,
  objects: EditorObject[],
  scale: number,
  opaque: boolean,
): Promise<HTMLCanvasElement> {
  const pt = pointSize(page)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(pt.w * scale))
  canvas.height = Math.max(1, Math.round(pt.h * scale))
  const ctx = canvas.getContext('2d')!

  if (opaque) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }

  // Apply page rotation around the canvas center, then draw in unrotated
  // page-point space (× scale).
  ctx.save()
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((page.rotation * Math.PI) / 180)
  ctx.translate((-page.width * scale) / 2, (-page.height * scale) / 2)

  if (page.bg) {
    const img = await preloadImage(page.bg)
    ctx.drawImage(img, 0, 0, page.width * scale, page.height * scale)
  }
  const pageObjects = objects.filter((o) => o.page >= 0)
  await preloadAll(
    pageObjects
      .filter((o) => o.type === 'image' || o.type === 'signature')
      .map((o) => (o as any).src),
  )
  for (const o of pageObjects) drawObject(ctx, o, scale)

  ctx.restore()
  return canvas
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('canvas encode failed'))),
      mime,
      quality,
    )
  })
}

async function blobBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer())
}

// ── Builders per format ───────────────────────────────────────────────────────

interface NamedBlob {
  name: string
  blob: Blob
}

async function buildImages(
  input: ExportInput,
  indices: number[],
  ext: 'png' | 'jpg' | 'webp',
  scale: number,
  quality: number,
  flatten: boolean,
): Promise<NamedBlob[]> {
  const opaque = flatten || ext === 'jpg'
  const out: NamedBlob[] = []
  const pad = String(indices.length).length
  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i]
    const canvas = await composePage(input.pages[idx], objectsFor(input, idx), scale, opaque)
    const blob = await canvasToBlob(canvas, MIME[ext], quality)
    const num = String(i + 1).padStart(pad, '0')
    const name = indices.length === 1 ? `${input.fileName}.${ext}` : `${input.fileName}-${num}.${ext}`
    out.push({ name, blob })
  }
  return out
}

async function buildPdf(
  input: ExportInput,
  indices: number[],
  scale: number,
  quality: number,
  vector: boolean,
): Promise<Blob> {
  const pdf = await PDFDocument.create()
  const copyCache = new Map<string, PDFDocument>()

  for (const idx of indices) {
    const page = input.pages[idx]
    const objs = objectsFor(input, idx)
    const canUseVector = vector && page.source && objs.length === 0 && getSourceBytes(page.source.docId)

    if (canUseVector && page.source) {
      // Pure passthrough of an untouched original page → crisp vector & tiny.
      let src = copyCache.get(page.source.docId)
      if (!src) {
        src = await PDFDocument.load(getSourceBytes(page.source.docId)!)
        copyCache.set(page.source.docId, src)
      }
      const [copied] = await pdf.copyPages(src, [page.source.pageIndex])
      if (page.rotation) {
        const base = copied.getRotation().angle
        copied.setRotation({ type: 'degrees', angle: (base + page.rotation) % 360 } as any)
      }
      pdf.addPage(copied)
    } else {
      // Flatten (background + annotations) to a raster page.
      const opaque = true
      const canvas = await composePage(page, objs, scale, opaque)
      const jpg = await canvasToBlob(canvas, 'image/jpeg', quality)
      const embedded = await pdf.embedJpg(await blobBytes(jpg))
      const pt = pointSize(page)
      const p = pdf.addPage([pt.w, pt.h])
      p.drawImage(embedded, { x: 0, y: 0, width: pt.w, height: pt.h })
    }
  }
  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

async function buildSvg(
  input: ExportInput,
  indices: number[],
  scale: number,
  quality: number,
): Promise<NamedBlob[]> {
  const out: NamedBlob[] = []
  const pad = String(indices.length).length
  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i]
    const page = input.pages[idx]
    const pt = pointSize(page)
    const canvas = await composePage(page, objectsFor(input, idx), scale, false)
    const href = canvas.toDataURL('image/png', quality)
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${pt.w}" height="${pt.h}" ` +
      `viewBox="0 0 ${pt.w} ${pt.h}">` +
      `<image href="${href}" x="0" y="0" width="${pt.w}" height="${pt.h}"/></svg>`
    const num = String(i + 1).padStart(pad, '0')
    const name = indices.length === 1 ? `${input.fileName}.svg` : `${input.fileName}-${num}.svg`
    out.push({ name, blob: new Blob([svg], { type: 'image/svg+xml' }) })
  }
  return out
}

async function buildText(input: ExportInput, indices: number[]): Promise<Blob> {
  const parts: string[] = []
  const textCache = new Map<string, string[]>()
  for (const idx of indices) {
    const page = input.pages[idx]
    let pageText = ''
    if (page.source) {
      const key = page.source.docId
      if (!textCache.has(key)) {
        const doc = await getSourceDoc(key)
        if (doc) {
          const full = await extractPdfText(doc)
          textCache.set(key, full.split('\n\n'))
        } else {
          textCache.set(key, [])
        }
      }
      pageText = textCache.get(key)?.[page.source.pageIndex] ?? ''
    }
    const overlays = objectsFor(input, idx)
      .filter((o): o is Extract<EditorObject, { type: 'text' }> => o.type === 'text')
      .map((o) => o.text)
      .join('\n')
    parts.push(`--- Page ${idx + 1} ---\n${[pageText, overlays].filter(Boolean).join('\n')}`.trimEnd())
  }
  return new Blob([parts.join('\n\n')], { type: 'text/plain' })
}

function objectsFor(input: ExportInput, pageIndex: number): EditorObject[] {
  return input.objects.filter((o) => o.page === pageIndex)
}

// ── Orchestration ─────────────────────────────────────────────────────────────

async function buildOnce(
  input: ExportInput,
  indices: number[],
  opts: ExportOptions,
  scale: number,
  quality: number,
): Promise<NamedBlob[]> {
  switch (opts.format) {
    case 'pdf':
      return [{ name: `${input.fileName}.pdf`, blob: await buildPdf(input, indices, scale, quality, opts.vector) }]
    case 'png':
    case 'jpg':
    case 'webp':
      return buildImages(input, indices, opts.format, scale, quality, opts.flatten)
    case 'svg':
      return buildSvg(input, indices, scale, quality)
    case 'txt':
      return [{ name: `${input.fileName}.txt`, blob: await buildText(input, indices) }]
  }
}

function totalBytes(items: NamedBlob[]): number {
  return items.reduce((sum, it) => sum + it.blob.size, 0)
}

async function zipItems(items: NamedBlob[]): Promise<Blob> {
  const zip = new JSZip()
  for (const it of items) zip.file(it.name, it.blob)
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } })
}

export interface ExportProgress {
  phase: string
  iteration?: number
}

/**
 * Run a full export. In auto mode it binary-searches render scale/quality to fit
 * under `targetBytes`; in manual mode it uses the supplied scale/quality directly.
 * Multi-file outputs (or the zip toggle) are bundled with JSZip.
 */
export async function exportDocument(
  input: ExportInput,
  opts: ExportOptions,
  onProgress?: (p: ExportProgress) => void,
): Promise<ExportResult> {
  input = { ...input, fileName: sanitizeFileNameBase(input.fileName) }
  const indices = resolvePageIndices(opts, input.pages.length, input.current)
  if (indices.length === 0) throw new Error('No pages selected for export.')

  const isRaster = opts.format !== 'txt'
  let scale = opts.scale
  let quality = opts.quality
  let tuning: ExportResult['tuning']

  if (isRaster && opts.format !== 'svg' && opts.sizeMode === 'auto') {
    onProgress?.({ phase: 'Finding best fit for target size…' })
    const measure = async (s: number, q: number) => {
      const items = await buildOnce(input, indices, opts, s, q)
      return totalBytes(items)
    }
    const result = await tuneToTarget(measure, opts.targetBytes, DEFAULT_TUNE)
    scale = result.scale
    quality = result.quality
    tuning = {
      iterations: result.iterations,
      finalScale: result.scale,
      finalQuality: result.quality,
      hitTarget: result.hitTarget,
    }
  }

  onProgress?.({ phase: 'Rendering pages…' })
  const items = await buildOnce(input, indices, opts, scale, quality)

  // Decide whether to bundle.
  const mustZip = items.length > 1 // multiple files can't be one download
  const doZip = opts.zip || mustZip

  let blob: Blob
  let fileName: string
  if (doZip) {
    onProgress?.({ phase: 'Compressing archive…' })
    blob = await zipItems(items)
    fileName = `${input.fileName}.zip`
  } else {
    blob = items[0].blob
    fileName = items[0].name
  }

  return {
    blob,
    fileName,
    bytes: blob.size,
    pages: indices.length,
    tuning,
  }
}

export function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
