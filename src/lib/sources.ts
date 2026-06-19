// A module-level (non-reactive) registry for the raw bytes of imported PDFs.
//
// These buffers can be multi-megabyte, so they must NOT live in React state —
// otherwise every undo/redo snapshot would deep-clone them. The editor store
// only ever holds lightweight `docId` references; the bytes live here.
import { loadPdf, type pdfjsLib } from './pdfjs'

const bytesById = new Map<string, Uint8Array>()
const docCache = new Map<string, Promise<pdfjsLib.PDFDocumentProxy>>()

export function registerSource(docId: string, bytes: Uint8Array): void {
  bytesById.set(docId, bytes)
}

export function registerSources(sources: Record<string, Uint8Array>): void {
  for (const [id, bytes] of Object.entries(sources)) registerSource(id, bytes)
}

export function getSourceBytes(docId: string): Uint8Array | undefined {
  return bytesById.get(docId)
}

export function getSourceDoc(docId: string): Promise<pdfjsLib.PDFDocumentProxy> | undefined {
  if (!bytesById.has(docId)) return undefined
  if (!docCache.has(docId)) {
    docCache.set(docId, loadPdf(bytesById.get(docId)!))
  }
  return docCache.get(docId)
}

export function hasSource(docId: string): boolean {
  return bytesById.has(docId)
}

export function clearSources(): void {
  bytesById.clear()
  docCache.clear()
}
