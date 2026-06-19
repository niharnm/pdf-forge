// Central PDF.js configuration. The worker is bundled by Vite via the `?url`
// import so it works identically in local dev and on Vercel.
import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

export { pdfjsLib }

export interface RenderedPage {
  dataUrl: string
  width: number // points
  height: number // points
}

/**
 * Render one page of a PDF to a raster data URL.
 * `scale` multiplies the page's natural point size; 2 ≈ 144dpi.
 */
export async function renderPdfPage(
  doc: pdfjsLib.PDFDocumentProxy,
  pageIndex: number,
  scale: number,
  format: 'image/png' | 'image/jpeg' = 'image/png',
  quality = 0.92,
): Promise<RenderedPage> {
  const page = await doc.getPage(pageIndex + 1)
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(viewport.width))
  canvas.height = Math.max(1, Math.floor(viewport.height))
  const ctx = canvas.getContext('2d')!
  if (format === 'image/jpeg') {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  await page.render({ canvasContext: ctx, viewport, intent: 'display' }).promise
  const natural = page.getViewport({ scale: 1 })
  page.cleanup()
  return {
    dataUrl: canvas.toDataURL(format, quality),
    width: natural.width,
    height: natural.height,
  }
}

export async function loadPdf(bytes: Uint8Array): Promise<pdfjsLib.PDFDocumentProxy> {
  // pdf.js transfers/neuters the buffer; hand it a copy so callers keep their bytes.
  const copy = bytes.slice()
  return pdfjsLib.getDocument({ data: copy }).promise
}

/** Extract the plain-text layer of a PDF (best-effort, for TXT export). */
export async function extractPdfText(doc: pdfjsLib.PDFDocumentProxy): Promise<string> {
  const out: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const strings = content.items.map((it: any) => ('str' in it ? it.str : '')).join(' ')
    out.push(strings)
    page.cleanup()
  }
  return out.join('\n\n')
}
