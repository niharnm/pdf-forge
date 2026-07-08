import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement>

const base = (props: P) => ({
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  ...props,
})

export const IconSelect = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 3l7 17 2.5-6.5L20 11 4 3z" />
  </svg>
)
export const IconHand = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 13V5.5a1.5 1.5 0 013 0V12m0-1V4.5a1.5 1.5 0 013 0V12m0-.5V6.5a1.5 1.5 0 013 0V14a6 6 0 01-6 6h-1.5a5 5 0 01-3.6-1.5L5 16" />
  </svg>
)
export const IconPen = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 19l7-7-4-4-7 7-1 5 5-1z" />
    <path d="M15 8l1-1" />
  </svg>
)
export const IconHighlighter = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 20h6" />
    <path d="M14 4l6 6-8 8H7l-2-2 9-8z" />
  </svg>
)
export const IconSquare = (p: P) => (
  <svg {...base(p)}>
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
  </svg>
)
export const IconCircle = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8" />
  </svg>
)
export const IconLine = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 19L19 5" />
  </svg>
)
export const IconArrow = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 19L19 5" />
    <path d="M11 5h8v8" />
  </svg>
)
export const IconText = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 6V5h14v1" />
    <path d="M12 5v14" />
    <path d="M9 19h6" />
  </svg>
)
export const IconSignature = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 18c3-7 5-10 6-8 1.1 2.2-3.4 7.6-1 8 1.6.3 3.6-2.4 5-4 0 2 .7 4 2.2 4 1.2 0 2.1-1.1 3.8-3" />
    <path d="M4 21h16" />
  </svg>
)
export const IconImage = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="M21 16l-5-5L5 20" />
  </svg>
)
export const IconEraser = (p: P) => (
  <svg {...base(p)}>
    <path d="M16 4l4 4-9 9H7l-3-3 9-9z" />
    <path d="M9 21h11" />
  </svg>
)
export const IconCleanup = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 17h14" />
    <path d="M8 14l7-7 3 3-7 7H8z" />
    <path d="M12 7l3 3" />
  </svg>
)
export const IconShield = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3l7 3v5c0 4.2-2.6 7.7-7 10-4.4-2.3-7-5.8-7-10V6l7-3z" />
    <path d="M9 12l2 2 4-5" />
  </svg>
)
export const IconSpark = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" />
  </svg>
)
export const IconUndo = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 7L4 12l5 5" />
    <path d="M4 12h11a5 5 0 010 10h-1" />
  </svg>
)
export const IconRedo = (p: P) => (
  <svg {...base(p)}>
    <path d="M15 7l5 5-5 5" />
    <path d="M20 12H9a5 5 0 000 10h1" />
  </svg>
)
export const IconZoomIn = (p: P) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="7" />
    <path d="M11 8v6M8 11h6M20 20l-3.5-3.5" />
  </svg>
)
export const IconZoomOut = (p: P) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="7" />
    <path d="M8 11h6M20 20l-3.5-3.5" />
  </svg>
)
export const IconFit = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </svg>
)
export const IconDownload = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3v12" />
    <path d="M7 11l5 5 5-5" />
    <path d="M5 21h14" />
  </svg>
)
export const IconUpload = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 17V5" />
    <path d="M7 9l5-5 5 5" />
    <path d="M5 21h14" />
  </svg>
)
export const IconPlus = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
export const IconTrash = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 7h16" />
    <path d="M9 7V5h6v2" />
    <path d="M6 7l1 13h10l1-13" />
    <path d="M10 11v6M14 11v6" />
  </svg>
)
export const IconCopy = (p: P) => (
  <svg {...base(p)}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" />
  </svg>
)
export const IconRotate = (p: P) => (
  <svg {...base(p)}>
    <path d="M21 12a9 9 0 11-3-6.7L21 7" />
    <path d="M21 3v4h-4" />
  </svg>
)
export const IconRotateCcw = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 12a9 9 0 103-6.7L3 7" />
    <path d="M3 3v4h4" />
  </svg>
)
export const IconChevronUp = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 15l6-6 6 6" />
  </svg>
)
export const IconChevronDown = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 9l6 6 6-6" />
  </svg>
)
export const IconLayers = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3l9 5-9 5-9-5 9-5z" />
    <path d="M3 13l9 5 9-5" />
  </svg>
)
export const IconFile = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 3h8l5 5v13H6z" />
    <path d="M14 3v5h5" />
  </svg>
)
export const IconX = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
)
export const IconBringFront = (p: P) => (
  <svg {...base(p)}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M4 16V4h12" />
  </svg>
)
export const IconSendBack = (p: P) => (
  <svg {...base(p)}>
    <rect x="4" y="4" width="12" height="12" rx="2" />
    <path d="M20 8v12H8" />
  </svg>
)
export const IconLogo = (p: P) => (
  <svg {...base({ ...p, strokeWidth: 1.6 })}>
    <path d="M7 4h7l4 4v12H7z" />
    <path d="M14 4v4h4" />
    <path d="M9.5 16l2.4-2.6a1.1 1.1 0 011.6 0l.3.3 1.9-2" stroke="#ff6b3d" />
  </svg>
)
