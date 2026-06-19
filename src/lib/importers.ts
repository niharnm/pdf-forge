import { nanoid } from 'nanoid'
import { marked } from 'marked'
import type { ImportedDoc, PageModel } from '../types'
import { loadPdf, renderPdfPage } from './pdfjs'
import {
  htmlToBlocks,
  renderBlocksToPages,
  textToBlocks,
  type Block,
} from './textLayout'

const PX_TO_PT = 72 / 96

export type ImportKind = 'pdf' | 'image' | 'svg' | 'text' | 'markdown' | 'docx' | 'unknown'

export function detectKind(file: File): ImportKind {
  const name = file.name.toLowerCase()
  const ext = name.split('.').pop() || ''
  const mime = file.type.toLowerCase()
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf'
  if (ext === 'svg' || mime === 'image/svg+xml') return 'svg'
  if (mime.startsWith('image/')) return 'image'
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'ico'].includes(ext)) return 'image'
  if (['md', 'markdown', 'mdown'].includes(ext)) return 'markdown'
  if (ext === 'docx') return 'docx'
  if (['txt', 'text', 'log', 'csv', 'json', 'js', 'ts', 'py', 'html', 'css', 'xml', 'yaml', 'yml'].includes(ext))
    return 'text'
  if (mime.startsWith('text/')) return 'text'
  return 'unknown'
}

export async function importFile(file: File): Promise<ImportedDoc> {
  const kind = detectKind(file)
  switch (kind) {
    case 'pdf':
      return importPdf(file)
    case 'image':
      return importImage(file)
    case 'svg':
      return importSvg(file)
    case 'markdown':
      return importMarkdown(file)
    case 'docx':
      return importDocx(file)
    case 'text':
      return importText(file)
    default:
      // Last-ditch: try to read it as text so *something* shows up.
      return importText(file, [
        `"${file.name}" has an unrecognized type (${file.type || 'unknown'}). Imported as plain text — it may look garbled.`,
      ])
  }
}

export async function importFiles(files: File[]): Promise<ImportedDoc> {
  const all = await Promise.all(files.map(importFile))
  const merged: ImportedDoc = {
    pages: [],
    fileName: files.length === 1 ? files[0].name : `${files.length} files`,
    sources: {},
    warnings: [],
  }
  for (const d of all) {
    merged.pages.push(...d.pages)
    Object.assign(merged.sources, d.sources)
    merged.warnings.push(...d.warnings)
  }
  return merged
}

// ── PDF ───────────────────────────────────────────────────────────────────────

async function importPdf(file: File): Promise<ImportedDoc> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const docId = nanoid(10)
  const doc = await loadPdf(bytes)
  const pages: PageModel[] = []
  for (let i = 0; i < doc.numPages; i++) {
    const rendered = await renderPdfPage(doc, i, 2, 'image/png')
    pages.push({
      id: nanoid(8),
      width: rendered.width,
      height: rendered.height,
      rotation: 0,
      bg: rendered.dataUrl,
      source: { docId, pageIndex: i },
      label: `${file.name} · p${i + 1}`,
    })
  }
  return { pages, fileName: file.name, sources: { [docId]: bytes }, warnings: [] }
}

// ── Raster image ──────────────────────────────────────────────────────────────

async function importImage(file: File): Promise<ImportedDoc> {
  const dataUrl = await readAsDataURL(file)
  const { w, h } = await imageSize(dataUrl)
  return {
    pages: [
      {
        id: nanoid(8),
        width: Math.max(1, Math.round(w * PX_TO_PT)),
        height: Math.max(1, Math.round(h * PX_TO_PT)),
        rotation: 0,
        bg: dataUrl,
        source: null,
        label: file.name,
      },
    ],
    fileName: file.name,
    sources: {},
    warnings: [],
  }
}

// ── SVG (rasterized to a page bitmap) ─────────────────────────────────────────

async function importSvg(file: File): Promise<ImportedDoc> {
  const text = await file.text()
  const blob = new Blob([text], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)
  try {
    let { w, h } = await imageSize(url)
    if (!w || !h) {
      w = 1024
      h = 768
    }
    const scale = 2
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    const ctx = canvas.getContext('2d')!
    const img = await loadImage(url)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return {
      pages: [
        {
          id: nanoid(8),
          width: Math.round(w * PX_TO_PT),
          height: Math.round(h * PX_TO_PT),
          rotation: 0,
          bg: canvas.toDataURL('image/png'),
          source: null,
          label: file.name,
        },
      ],
      fileName: file.name,
      sources: {},
      warnings: [],
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

// ── Text / Markdown / DOCX → typeset pages ────────────────────────────────────

async function importText(file: File, warnings: string[] = []): Promise<ImportedDoc> {
  const text = await file.text()
  const blocks = textToBlocks(text)
  return blocksDoc(blocks, file.name, warnings)
}

async function importMarkdown(file: File): Promise<ImportedDoc> {
  const md = await file.text()
  const html = await marked.parse(md, { async: true })
  const blocks = htmlToBlocks(html)
  return blocksDoc(blocks, file.name, [])
}

async function importDocx(file: File): Promise<ImportedDoc> {
  const warnings: string[] = []
  try {
    // mammoth is heavy; load it only when a .docx actually arrives.
    const mammoth = await import('mammoth/mammoth.browser')
    const arrayBuffer = await file.arrayBuffer()
    const result = await (mammoth as any).convertToHtml({ arrayBuffer })
    const blocks = htmlToBlocks(result.value || '')
    warnings.push(
      'DOCX import is simplified: headings, paragraphs, and lists are preserved; exact fonts, tables, and images may differ.',
    )
    if (!blocks.length) warnings.push('No readable text was found in the DOCX.')
    return blocksDoc(blocks, file.name, warnings)
  } catch (err) {
    // Fall back to a friendly empty page rather than crashing the import.
    return blocksDoc(
      [{ type: 'p', text: `Could not parse "${file.name}" as DOCX (${(err as Error).message}).` }],
      file.name,
      ['DOCX parsing failed — the file may be corrupt or password-protected.'],
    )
  }
}

function blocksDoc(blocks: Block[], fileName: string, warnings: string[]): ImportedDoc {
  const laid = renderBlocksToPages(blocks.length ? blocks : [{ type: 'p', text: '(empty document)' }])
  const pages: PageModel[] = laid.map((p, i) => ({
    id: nanoid(8),
    width: p.width,
    height: p.height,
    rotation: 0,
    bg: p.dataUrl,
    source: null,
    label: `${fileName} · p${i + 1}`,
  }))
  return { pages, fileName, sources: {}, warnings }
}

// ── small async helpers ───────────────────────────────────────────────────────

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image load failed'))
    img.src = src
  })
}

async function imageSize(src: string): Promise<{ w: number; h: number }> {
  const img = await loadImage(src)
  return { w: img.naturalWidth || img.width, h: img.naturalHeight || img.height }
}
