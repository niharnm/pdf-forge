import { describe, expect, it } from 'vitest'
import { detectKind } from '../src/lib/importers'
import { htmlToBlocks, textToBlocks } from '../src/lib/textLayout'

function file(name: string, type = ''): File {
  return new File(['x'], name, { type })
}

describe('detectKind', () => {
  it('detects by extension', () => {
    expect(detectKind(file('a.pdf'))).toBe('pdf')
    expect(detectKind(file('b.PNG'))).toBe('image')
    expect(detectKind(file('c.svg'))).toBe('svg')
    expect(detectKind(file('d.md'))).toBe('markdown')
    expect(detectKind(file('e.docx'))).toBe('docx')
    expect(detectKind(file('f.txt'))).toBe('text')
    expect(detectKind(file('g.json'))).toBe('text')
  })
  it('falls back to mime type', () => {
    expect(detectKind(file('noext', 'application/pdf'))).toBe('pdf')
    expect(detectKind(file('noext', 'image/jpeg'))).toBe('image')
  })
  it('returns unknown for mystery files', () => {
    expect(detectKind(file('weird.xyz'))).toBe('unknown')
  })
})

describe('textToBlocks', () => {
  it('splits paragraphs on blank lines', () => {
    const blocks = textToBlocks('Hello world\n\nSecond para')
    expect(blocks).toHaveLength(2)
    expect(blocks[0]).toMatchObject({ type: 'p', text: 'Hello world' })
  })
  it('drops empty paragraphs', () => {
    expect(textToBlocks('\n\n\n')).toHaveLength(0)
  })
})

describe('htmlToBlocks', () => {
  it('maps headings, paragraphs and lists', () => {
    const blocks = htmlToBlocks('<h1>Title</h1><p>Body text</p><ul><li>one</li><li>two</li></ul>')
    expect(blocks[0]).toMatchObject({ type: 'h1', text: 'Title' })
    expect(blocks[1]).toMatchObject({ type: 'p', text: 'Body text' })
    expect(blocks[2]).toMatchObject({ type: 'li', text: 'one' })
    expect(blocks[3]).toMatchObject({ type: 'li', text: 'two', ordered: false })
  })
  it('numbers ordered lists', () => {
    const blocks = htmlToBlocks('<ol><li>a</li><li>b</li></ol>')
    expect(blocks[0]).toMatchObject({ ordered: true, index: 1 })
    expect(blocks[1]).toMatchObject({ ordered: true, index: 2 })
  })
})
