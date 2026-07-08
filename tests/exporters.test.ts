import { describe, expect, it } from 'vitest'
import {
  parseRange,
  previewExportFileName,
  resolvePageIndices,
  sanitizeFileNameBase,
  stripKnownExportExtension,
} from '../src/lib/exporters'

describe('parseRange', () => {
  it('parses comma + dash ranges', () => {
    expect(parseRange('1-3,5', 10)).toEqual([0, 1, 2, 4])
  })
  it('clamps out-of-range and dedupes', () => {
    expect(parseRange('0,1,1,99,4', 5)).toEqual([0, 3])
  })
  it('handles reversed ranges', () => {
    expect(parseRange('5-3', 10)).toEqual([2, 3, 4])
  })
  it('ignores empty segments', () => {
    expect(parseRange(' , 2 , ', 5)).toEqual([1])
  })
})

describe('resolvePageIndices', () => {
  it('all → every index', () => {
    expect(resolvePageIndices({ pageRange: 'all', customRange: '' }, 3, 0)).toEqual([0, 1, 2])
  })
  it('current → single index', () => {
    expect(resolvePageIndices({ pageRange: 'current', customRange: '' }, 5, 2)).toEqual([2])
  })
  it('custom → parsed range', () => {
    expect(resolvePageIndices({ pageRange: 'custom', customRange: '2-4' }, 6, 0)).toEqual([1, 2, 3])
  })
})

describe('export file names', () => {
  it('strips known export extensions before adding the chosen format', () => {
    expect(stripKnownExportExtension('waiver.pdf')).toBe('waiver')
    expect(stripKnownExportExtension('scan.final')).toBe('scan.final')
  })

  it('sanitizes names for downloads', () => {
    expect(sanitizeFileNameBase('  client: waiver?.pdf  ')).toBe('client- waiver')
    expect(sanitizeFileNameBase('   ', 'fallback')).toBe('fallback')
  })

  it('previews the final single-file name', () => {
    expect(
      previewExportFileName(
        'signed waiver.pdf',
        { format: 'pdf', zip: false, pageRange: 'all', customRange: '' },
        1,
        0,
      ),
    ).toBe('signed waiver.pdf')
  })

  it('previews a zip when image export spans multiple pages', () => {
    expect(
      previewExportFileName(
        'pages',
        { format: 'png', zip: false, pageRange: 'all', customRange: '' },
        3,
        0,
      ),
    ).toBe('pages.zip')
  })
})
