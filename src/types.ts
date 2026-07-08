// ───────────────────────────────────────────────────────────────────────────
// PDF Forge — core domain types
//
// Coordinate convention: every object stores its geometry in *page space*,
// measured in PDF points (1pt = 1/72 inch), with the origin at the TOP-LEFT of
// the page and the y-axis pointing DOWN (screen convention). Conversion to
// pdf-lib's bottom-left / y-up space happens only at export time.
// ───────────────────────────────────────────────────────────────────────────

export type Tool =
  | 'select'
  | 'pan'
  | 'pen'
  | 'highlighter'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'text'
  | 'image'
  | 'signature'
  | 'cleanup'
  | 'eraser'

export interface Point {
  x: number
  y: number
}

interface BaseObject {
  id: string
  page: number
  opacity: number
  rotation: number // degrees clockwise around the object's center
}

export interface PathObject extends BaseObject {
  type: 'path' | 'highlight'
  points: Point[]
  stroke: string
  width: number
}

export interface ShapeObject extends BaseObject {
  type: 'rect' | 'ellipse'
  x: number
  y: number
  w: number
  h: number
  stroke: string
  fill: string | null
  width: number
}

export interface LineObject extends BaseObject {
  type: 'line' | 'arrow'
  x1: number
  y1: number
  x2: number
  y2: number
  stroke: string
  width: number
}

export interface TextObject extends BaseObject {
  type: 'text'
  x: number
  y: number
  w: number
  h?: number
  text: string
  color: string
  fontSize: number
  bold: boolean
  italic: boolean
  align: 'left' | 'center' | 'right'
  lineHeight?: number
}

export interface ImageObject extends BaseObject {
  type: 'image'
  x: number
  y: number
  w: number
  h: number
  src: string // data URL
}

export interface SignatureObject extends BaseObject {
  type: 'signature'
  x: number
  y: number
  w: number
  h: number
  src: string // transparent PNG data URL
}

export interface CleanupObject extends BaseObject {
  type: 'cleanup'
  x: number
  y: number
  w: number
  h: number
  fill: string
}

export type EditorObject =
  | PathObject
  | ShapeObject
  | LineObject
  | TextObject
  | ImageObject
  | SignatureObject
  | CleanupObject

export type ObjectType = EditorObject['type']

/** A reference back to an original imported PDF page, enabling crisp vector re-export. */
export interface PdfSource {
  docId: string // key into the source-PDF registry (raw bytes kept in memory)
  pageIndex: number
}

export interface PageModel {
  id: string
  width: number // points (unrotated)
  height: number // points (unrotated)
  rotation: 0 | 90 | 180 | 270
  /** Rendered background bitmap as a data URL (null = blank page). */
  bg: string | null
  /** Present when this page originated from a PDF — used for vector re-export. */
  source: PdfSource | null
  label?: string
}

export interface DocumentModel {
  pages: PageModel[]
  objects: EditorObject[]
  fileName: string
}

// ── Export configuration ────────────────────────────────────────────────────

export type ExportFormat =
  | 'pdf'
  | 'png'
  | 'jpg'
  | 'webp'
  | 'svg'
  | 'txt'

export type SizeMode = 'auto' | 'manual'

export interface ExportOptions {
  format: ExportFormat
  pageRange: 'all' | 'current' | 'custom'
  customRange: string // e.g. "1-3,5"
  sizeMode: SizeMode
  /** auto mode: hard ceiling in bytes (e.g. 7 * 1024 * 1024). */
  targetBytes: number
  /** manual mode: 0..1 raster quality. */
  quality: number
  /** manual mode: render scale relative to 96dpi baseline (1 = 100%). */
  scale: number
  /** PDF only: keep original PDF pages as vectors + overlay annotations. */
  vector: boolean
  /** Wrap output in a .zip archive. */
  zip: boolean
  /** White background instead of transparent (png/webp). */
  flatten: boolean
}

export interface ExportResult {
  blob: Blob
  fileName: string
  bytes: number
  pages: number
  /** Diagnostics from the size-tuner, when auto mode ran. */
  tuning?: {
    iterations: number
    finalScale: number
    finalQuality: number
    hitTarget: boolean
  }
}

// ── Import result ─────────────────────────────────────────────────────────────

export interface ImportedDoc {
  pages: PageModel[]
  fileName: string
  /** Raw bytes of any source PDFs encountered, keyed by docId. */
  sources: Record<string, Uint8Array>
  warnings: string[]
}
