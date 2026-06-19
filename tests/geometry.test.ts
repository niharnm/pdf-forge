import { describe, expect, it } from 'vitest'
import {
  hexToRgb01,
  hitTest,
  objectBounds,
  pointsToSvgPath,
  unionBounds,
} from '../src/lib/geometry'
import type { EditorObject } from '../src/types'

const filledRect: EditorObject = {
  id: 'r1',
  page: 0,
  type: 'rect',
  x: 10,
  y: 10,
  w: 100,
  h: 50,
  stroke: '#000',
  fill: '#f00',
  width: 2,
  opacity: 1,
  rotation: 0,
}

describe('objectBounds', () => {
  it('computes rect bounds', () => {
    expect(objectBounds(filledRect)).toEqual({ x: 10, y: 10, w: 100, h: 50 })
  })
  it('computes path bounds including stroke padding', () => {
    const path: EditorObject = {
      id: 'p',
      page: 0,
      type: 'path',
      points: [
        { x: 0, y: 0 },
        { x: 20, y: 30 },
      ],
      stroke: '#000',
      width: 4,
      opacity: 1,
      rotation: 0,
    }
    const b = objectBounds(path)
    expect(b.x).toBe(-2)
    expect(b.w).toBe(24)
  })
})

describe('hitTest', () => {
  it('hits inside a filled rect', () => {
    expect(hitTest(filledRect, { x: 50, y: 30 }, 2)).toBe(true)
  })
  it('misses outside', () => {
    expect(hitTest(filledRect, { x: 500, y: 500 }, 2)).toBe(false)
  })
  it('hits a line near its body', () => {
    const line: EditorObject = {
      id: 'l',
      page: 0,
      type: 'line',
      x1: 0,
      y1: 0,
      x2: 100,
      y2: 0,
      stroke: '#000',
      width: 2,
      opacity: 1,
      rotation: 0,
    }
    expect(hitTest(line, { x: 50, y: 1 }, 3)).toBe(true)
    expect(hitTest(line, { x: 50, y: 40 }, 3)).toBe(false)
  })
})

describe('unionBounds', () => {
  it('encloses multiple boxes', () => {
    const u = unionBounds([
      { x: 0, y: 0, w: 10, h: 10 },
      { x: 20, y: 20, w: 10, h: 10 },
    ])
    expect(u).toEqual({ x: 0, y: 0, w: 30, h: 30 })
  })
})

describe('pointsToSvgPath', () => {
  it('starts with a moveto', () => {
    const d = pointsToSvgPath([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
      { x: 5, y: 6 },
    ])
    expect(d.startsWith('M 1 2')).toBe(true)
    expect(d).toContain('Q')
  })
  it('handles a single point', () => {
    expect(pointsToSvgPath([{ x: 5, y: 5 }])).toContain('M 5 5')
  })
})

describe('hexToRgb01', () => {
  it('parses 6-digit hex', () => {
    expect(hexToRgb01('#ff0000')).toEqual({ r: 1, g: 0, b: 0 })
  })
  it('expands 3-digit hex', () => {
    expect(hexToRgb01('#fff')).toEqual({ r: 1, g: 1, b: 1 })
  })
})
