import { create } from 'zustand'
import { nanoid } from 'nanoid'
import type {
  EditorObject,
  ImportedDoc,
  PageModel,
  Tool,
} from '../types'
import { registerSources } from '../lib/sources'

// ── Drawing style (the "current brush") ──────────────────────────────────────
export interface StyleState {
  stroke: string
  fill: string | null
  width: number
  opacity: number
  highlightColor: string
  highlightWidth: number
  fontSize: number
  textColor: string
  bold: boolean
  italic: boolean
  fontScale: number
}

export const DEFAULT_STYLE: StyleState = {
  stroke: '#ff4747',
  fill: null,
  width: 3,
  opacity: 1,
  highlightColor: '#ffe14d',
  highlightWidth: 16,
  fontSize: 18,
  textColor: '#111111',
  bold: false,
  italic: false,
  fontScale: 1,
}

interface Snapshot {
  pages: PageModel[]
  objects: EditorObject[]
}

export interface EditorState {
  // document
  pages: PageModel[]
  objects: EditorObject[]
  fileName: string

  // view / interaction
  current: number // current page index
  selectedIds: string[]
  tool: Tool
  zoom: number
  style: StyleState

  // history
  past: Snapshot[]
  future: Snapshot[]

  // ui flags
  status: string
  busy: boolean

  // ── actions: view & tools ──
  setTool: (t: Tool) => void
  setStyle: (patch: Partial<StyleState>) => void
  setZoom: (z: number) => void
  setCurrent: (i: number) => void
  setStatus: (s: string) => void
  setBusy: (b: boolean) => void
  setFileName: (n: string) => void

  // ── selection ──
  select: (ids: string[]) => void
  selectOne: (id: string | null) => void
  toggleSelect: (id: string) => void
  selectAllOnPage: () => void
  clearSelection: () => void

  // ── history ──
  snapshot: () => Snapshot
  commit: (before: Snapshot) => void
  pushHistory: () => void
  undo: () => void
  redo: () => void
  canUndo: () => boolean
  canRedo: () => boolean

  // ── object mutations ──
  addObject: (o: EditorObject) => void
  updateObject: (id: string, patch: Partial<EditorObject>) => void
  removeObjects: (ids: string[]) => void
  duplicateSelection: () => void
  bringForward: (id: string) => void
  sendBackward: (id: string) => void
  objectsOnPage: (page: number) => EditorObject[]

  // ── document / pages ──
  loadDocument: (doc: ImportedDoc, append: boolean) => void
  newBlankDocument: (w?: number, h?: number) => void
  addBlankPage: (after?: number) => void
  deletePage: (index: number) => void
  duplicatePage: (index: number) => void
  movePage: (from: number, to: number) => void
  rotatePage: (index: number, delta: 90 | -90) => void
  resetAll: () => void
}

const LETTER = { w: 612, h: 792 }

function cloneSnapshot(s: Snapshot): Snapshot {
  return structuredClone(s)
}

/** Remap object.page indices after a page-list permutation. `map[old] = new | -1`. */
function remapObjects(objects: EditorObject[], map: number[]): EditorObject[] {
  const out: EditorObject[] = []
  for (const o of objects) {
    const np = map[o.page]
    if (np === undefined || np < 0) continue // page removed → drop its objects
    out.push(np === o.page ? o : { ...o, page: np })
  }
  return out
}

export const useEditor = create<EditorState>((set, get) => ({
  pages: [],
  objects: [],
  fileName: 'Untitled',
  current: 0,
  selectedIds: [],
  tool: 'select',
  zoom: 1,
  style: { ...DEFAULT_STYLE },
  past: [],
  future: [],
  status: 'Ready',
  busy: false,

  setTool: (t) =>
    set((s) => ({ tool: t, selectedIds: t === 'select' ? s.selectedIds : [] })),
  setStyle: (patch) => {
    set((s) => ({ style: { ...s.style, ...patch } }))
    // Live-apply style to the current selection.
    const { selectedIds } = get()
    if (selectedIds.length) {
      const before = get().snapshot()
      set((s) => ({
        objects: s.objects.map((o) => {
          if (!selectedIds.includes(o.id)) return o
          const next: any = { ...o }
          if (patch.stroke !== undefined && 'stroke' in o) next.stroke = patch.stroke
          if (patch.stroke !== undefined && o.type === 'text') next.color = patch.stroke
          if (patch.textColor !== undefined && o.type === 'text') next.color = patch.textColor
          if (patch.fill !== undefined && (o.type === 'rect' || o.type === 'ellipse'))
            next.fill = patch.fill
          if (patch.fill !== undefined && o.type === 'cleanup') next.fill = patch.fill ?? '#ffffff'
          if (patch.width !== undefined && 'width' in o) next.width = patch.width
          if (patch.opacity !== undefined) next.opacity = patch.opacity
          if (patch.fontSize !== undefined && o.type === 'text') next.fontSize = patch.fontSize
          if (patch.bold !== undefined && o.type === 'text') next.bold = patch.bold
          if (patch.italic !== undefined && o.type === 'text') next.italic = patch.italic
          return next
        }),
      }))
      get().commit(before)
    }
  },
  setZoom: (z) => set({ zoom: Math.max(0.1, Math.min(8, z)) }),
  setCurrent: (i) =>
    set((s) => ({ current: Math.max(0, Math.min(s.pages.length - 1, i)), selectedIds: [] })),
  setStatus: (status) => set({ status }),
  setBusy: (busy) => set({ busy }),
  setFileName: (fileName) => set({ fileName }),

  select: (ids) => set({ selectedIds: ids }),
  selectOne: (id) => set({ selectedIds: id ? [id] : [] }),
  toggleSelect: (id) =>
    set((s) => ({
      selectedIds: s.selectedIds.includes(id)
        ? s.selectedIds.filter((x) => x !== id)
        : [...s.selectedIds, id],
    })),
  selectAllOnPage: () =>
    set((s) => ({ selectedIds: s.objects.filter((o) => o.page === s.current).map((o) => o.id) })),
  clearSelection: () => set({ selectedIds: [] }),

  snapshot: () => ({
    pages: structuredClone(get().pages),
    objects: structuredClone(get().objects),
  }),
  commit: (before) =>
    set((s) => ({ past: [...s.past, cloneSnapshot(before)].slice(-100), future: [] })),
  pushHistory: () => {
    const before = get().snapshot()
    set((s) => ({ past: [...s.past, before].slice(-100), future: [] }))
  },
  undo: () => {
    const { past } = get()
    if (!past.length) return
    const prev = past[past.length - 1]
    const currentSnap = get().snapshot()
    set((s) => ({
      pages: prev.pages,
      objects: prev.objects,
      past: s.past.slice(0, -1),
      future: [...s.future, currentSnap].slice(-100),
      selectedIds: [],
      current: Math.min(s.current, prev.pages.length - 1),
    }))
  },
  redo: () => {
    const { future } = get()
    if (!future.length) return
    const next = future[future.length - 1]
    const currentSnap = get().snapshot()
    set((s) => ({
      pages: next.pages,
      objects: next.objects,
      future: s.future.slice(0, -1),
      past: [...s.past, currentSnap].slice(-100),
      selectedIds: [],
      current: Math.min(s.current, next.pages.length - 1),
    }))
  },
  canUndo: () => get().past.length > 0,
  canRedo: () => get().future.length > 0,

  addObject: (o) => {
    const before = get().snapshot()
    set((s) => ({ objects: [...s.objects, o], selectedIds: [o.id] }))
    get().commit(before)
  },
  updateObject: (id, patch) =>
    set((s) => ({
      objects: s.objects.map((o) => (o.id === id ? ({ ...o, ...patch } as EditorObject) : o)),
    })),
  removeObjects: (ids) => {
    if (!ids.length) return
    const before = get().snapshot()
    set((s) => ({
      objects: s.objects.filter((o) => !ids.includes(o.id)),
      selectedIds: s.selectedIds.filter((x) => !ids.includes(x)),
    }))
    get().commit(before)
  },
  duplicateSelection: () => {
    const { selectedIds, objects } = get()
    if (!selectedIds.length) return
    const before = get().snapshot()
    const copies: EditorObject[] = []
    for (const o of objects) {
      if (!selectedIds.includes(o.id)) continue
      const copy = structuredClone(o)
      copy.id = nanoid(10)
      shift(copy, 12, 12)
      copies.push(copy)
    }
    set((s) => ({ objects: [...s.objects, ...copies], selectedIds: copies.map((c) => c.id) }))
    get().commit(before)
  },
  bringForward: (id) => {
    const before = get().snapshot()
    set((s) => {
      const idx = s.objects.findIndex((o) => o.id === id)
      if (idx < 0 || idx === s.objects.length - 1) return s
      const arr = s.objects.slice()
      ;[arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]]
      return { objects: arr }
    })
    get().commit(before)
  },
  sendBackward: (id) => {
    const before = get().snapshot()
    set((s) => {
      const idx = s.objects.findIndex((o) => o.id === id)
      if (idx <= 0) return s
      const arr = s.objects.slice()
      ;[arr[idx], arr[idx - 1]] = [arr[idx - 1], arr[idx]]
      return { objects: arr }
    })
    get().commit(before)
  },
  objectsOnPage: (page) => get().objects.filter((o) => o.page === page),

  loadDocument: (doc, append) => {
    registerSources(doc.sources)
    if (append && get().pages.length) {
      const before = get().snapshot()
      const offset = get().pages.length
      set((s) => ({
        pages: [...s.pages, ...doc.pages],
        objects: s.objects, // imported pages start empty
        status: `Added ${doc.pages.length} page(s) from ${doc.fileName}`,
      }))
      void offset
      get().commit(before)
    } else {
      set({
        pages: doc.pages,
        objects: [],
        fileName: doc.fileName.replace(/\.[^.]+$/, ''),
        current: 0,
        selectedIds: [],
        past: [],
        future: [],
        status: `Loaded ${doc.pages.length} page(s) from ${doc.fileName}`,
      })
    }
  },
  newBlankDocument: (w = LETTER.w, h = LETTER.h) =>
    set({
      pages: [{ id: nanoid(8), width: w, height: h, rotation: 0, bg: null, source: null }],
      objects: [],
      fileName: 'Untitled',
      current: 0,
      selectedIds: [],
      past: [],
      future: [],
      status: 'New blank document',
    }),
  addBlankPage: (after) => {
    const before = get().snapshot()
    const at = after === undefined ? get().current : after
    const ref = get().pages[at]
    const page: PageModel = {
      id: nanoid(8),
      width: ref?.width ?? LETTER.w,
      height: ref?.height ?? LETTER.h,
      rotation: 0,
      bg: null,
      source: null,
    }
    set((s) => {
      const pages = s.pages.slice()
      pages.splice(at + 1, 0, page)
      const map = s.pages.map((_, i) => (i <= at ? i : i + 1))
      return { pages, objects: remapObjects(s.objects, map), current: at + 1 }
    })
    get().commit(before)
  },
  deletePage: (index) => {
    if (get().pages.length <= 1) {
      get().newBlankDocument()
      return
    }
    const before = get().snapshot()
    set((s) => {
      const pages = s.pages.filter((_, i) => i !== index)
      const map = s.pages.map((_, i) => (i === index ? -1 : i < index ? i : i - 1))
      return {
        pages,
        objects: remapObjects(s.objects, map),
        current: Math.max(0, Math.min(index, pages.length - 1)),
        selectedIds: [],
      }
    })
    get().commit(before)
  },
  duplicatePage: (index) => {
    const before = get().snapshot()
    set((s) => {
      const src = s.pages[index]
      if (!src) return s
      const copy: PageModel = { ...src, id: nanoid(8) }
      const pages = s.pages.slice()
      pages.splice(index + 1, 0, copy)
      // shift objects on pages after the insertion point
      const map = s.pages.map((_, i) => (i <= index ? i : i + 1))
      const shifted = remapObjects(s.objects, map)
      // clone objects belonging to the duplicated page onto the new page
      const clones = s.objects
        .filter((o) => o.page === index)
        .map((o) => ({ ...structuredClone(o), id: nanoid(10), page: index + 1 }))
      return { pages, objects: [...shifted, ...clones], current: index + 1 }
    })
    get().commit(before)
  },
  movePage: (from, to) => {
    if (from === to) return
    const before = get().snapshot()
    set((s) => {
      const pages = s.pages.slice()
      const [moved] = pages.splice(from, 1)
      pages.splice(to, 0, moved)
      // Build old→new index map.
      const map = new Array(s.pages.length).fill(-1)
      const order: number[] = s.pages.map((_, i) => i)
      const [mv] = order.splice(from, 1)
      order.splice(to, 0, mv)
      order.forEach((oldIdx, newIdx) => (map[oldIdx] = newIdx))
      return { pages, objects: remapObjects(s.objects, map), current: to }
    })
    get().commit(before)
  },
  rotatePage: (index, delta) => {
    const before = get().snapshot()
    set((s) => ({
      pages: s.pages.map((p, i) =>
        i === index
          ? { ...p, rotation: (((p.rotation + delta) % 360) + 360) % 360 as PageModel['rotation'] }
          : p,
      ),
    }))
    get().commit(before)
  },
  resetAll: () =>
    set({
      pages: [],
      objects: [],
      fileName: 'Untitled',
      current: 0,
      selectedIds: [],
      past: [],
      future: [],
      tool: 'select',
      status: 'Ready',
    }),
}))

function shift(o: EditorObject, dx: number, dy: number) {
  switch (o.type) {
    case 'path':
    case 'highlight':
      o.points = o.points.map((p) => ({ x: p.x + dx, y: p.y + dy }))
      break
    case 'line':
    case 'arrow':
      o.x1 += dx
      o.y1 += dy
      o.x2 += dx
      o.y2 += dy
      break
    default:
      ;(o as any).x += dx
      ;(o as any).y += dy
  }
}
