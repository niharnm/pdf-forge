import { expect, test } from '@playwright/test'

// Sets up a document in-browser (blank page + a few annotations) and runs the
// real export pipeline (canvas compositing + pdf-lib) returning diagnostics.
async function buildAndExport(page: any, opts: Record<string, unknown>) {
  return page.evaluate(async (o: Record<string, unknown>) => {
    const api = (window as any).__pdfForge
    const st = api.store.getState()
    const input = { pages: st.pages, objects: st.objects, fileName: 'e2e', current: st.current }
    const res = await api.exportDocument(input, o)
    const buf = new Uint8Array(await res.blob.arrayBuffer())
    const header = Array.from(buf.slice(0, 8))
    return { bytes: res.bytes, fileName: res.fileName, header, tuning: res.tuning ?? null }
  }, opts)
}

const PDF_OPTS = {
  format: 'pdf',
  pageRange: 'all',
  customRange: '',
  sizeMode: 'manual',
  targetBytes: 7 * 1024 * 1024,
  quality: 0.85,
  scale: 1.5,
  vector: true,
  zip: false,
  flatten: true,
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => !!(window as any).__pdfForge)
  // Reset to a known blank 600×400 doc and add varied annotations.
  await page.evaluate(() => {
    const st = (window as any).__pdfForge.store.getState()
    st.newBlankDocument(600, 400)
    const mk = (o: any) => st.addObject(o)
    mk({ id: 'a1', page: 0, type: 'path', points: [{ x: 40, y: 40 }, { x: 120, y: 90 }, { x: 200, y: 50 }], stroke: '#ff0000', width: 4, opacity: 1, rotation: 0 })
    mk({ id: 'a2', page: 0, type: 'rect', x: 250, y: 120, w: 150, h: 90, stroke: '#1f6feb', fill: '#ffe14d', width: 3, opacity: 1, rotation: 0 })
    mk({ id: 'a3', page: 0, type: 'arrow', x1: 60, y1: 250, x2: 220, y2: 320, stroke: '#37d67a', width: 3, opacity: 1, rotation: 0 })
    mk({ id: 'a4', page: 0, type: 'text', x: 300, y: 250, w: 240, text: 'Hello PDF Forge', color: '#111111', fontSize: 28, bold: true, italic: false, align: 'left', opacity: 1, rotation: 0 })
  })
})

test('app loads cleanly with a usable document', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await expect(page.getByText('PDF', { exact: false }).first()).toBeVisible()
  const pages = await page.evaluate(() => (window as any).__pdfForge.store.getState().pages.length)
  expect(pages).toBe(1)
  expect(errors, errors.join('\n')).toHaveLength(0)
})

test('extension quick-action launch opens the requested tool', async ({ page }) => {
  await page.goto('/?source=extension&tool=cleanup')
  await page.waitForFunction(() => !!(window as any).__pdfForge)
  await expect(page.getByText('Cleanup mode:', { exact: false })).toBeVisible()
  const tool = await page.evaluate(() => (window as any).__pdfForge.store.getState().tool)
  expect(tool).toBe('cleanup')
})

test('text tool creates and commits an editable textbox', async ({ page }) => {
  await page.getByTitle('Text (T)').click()

  const box = await page.locator('canvas').boundingBox()
  expect(box).not.toBeNull()
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)

  const editor = page.locator('textarea')
  await expect(editor).toBeVisible()
  await expect(editor).toBeFocused()
  await page.keyboard.type('Typed text works')
  await expect(editor).toHaveValue('Typed text works')

  await page.keyboard.press('Escape')
  await expect(editor).toHaveCount(0)

  const text = await page.evaluate(() => {
    const texts = (window as any).__pdfForge.store
      .getState()
      .objects.filter((o: any) => o.type === 'text')
    return texts.at(-1)?.text
  })
  expect(text).toBe('Typed text works')
})

test('cleanup tool whites out PDF content and exports', async ({ page }) => {
  await page.getByTitle('Clean up PDF content (W)').click()

  const box = await page.locator('canvas').boundingBox()
  expect(box).not.toBeNull()
  await page.mouse.move(box!.x + box!.width / 2 - 80, box!.y + box!.height / 2 - 30)
  await page.mouse.down()
  await page.mouse.move(box!.x + box!.width / 2 + 80, box!.y + box!.height / 2 + 30)
  await page.mouse.up()

  const cleanup = await page.evaluate(() => {
    const items = (window as any).__pdfForge.store
      .getState()
      .objects.filter((o: any) => o.type === 'cleanup')
    return items.at(-1)
  })
  expect(cleanup.fill).toBe('#ffffff')
  expect(cleanup.w).toBeGreaterThan(20)
  expect(cleanup.h).toBeGreaterThan(20)

  const r = await buildAndExport(page, PDF_OPTS)
  expect(r.header.slice(0, 4)).toEqual([0x25, 0x50, 0x44, 0x46])
  expect(r.bytes).toBeGreaterThan(800)
})

test('signature tool creates a typed signature and exports', async ({ page }) => {
  await page.getByTitle('Signature (S)').click()

  const box = await page.locator('canvas').boundingBox()
  expect(box).not.toBeNull()
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)

  await expect(page.getByText('Create signature')).toBeVisible()
  await page.getByRole('button', { name: 'Type' }).click()
  await page.getByPlaceholder('Type your name').fill('Nihar M')
  await page.getByRole('button', { name: 'Add signature' }).click()
  await page.waitForFunction(() =>
    (window as any).__pdfForge.store
      .getState()
      .objects.some((o: any) => o.type === 'signature'),
  )

  const signature = await page.evaluate(() => {
    const items = (window as any).__pdfForge.store
      .getState()
      .objects.filter((o: any) => o.type === 'signature')
    return items.at(-1)
  })
  expect(signature.src).toContain('data:image/png')
  expect(signature.w).toBeGreaterThan(50)
  expect(signature.h).toBeGreaterThan(10)

  const r = await buildAndExport(page, PDF_OPTS)
  expect(r.header.slice(0, 4)).toEqual([0x25, 0x50, 0x44, 0x46])
  expect(r.bytes).toBeGreaterThan(800)
})

test('legal links open terms and privacy with contact email', async ({ page }) => {
  await page.getByRole('button', { name: 'Terms' }).click()
  await expect(page.getByRole('heading', { name: 'Terms of Service' })).toBeVisible()
  await expect(page.getByText('nihar.manchikalapudi@gmail.com')).toBeVisible()
  await page.getByTitle('Close').click()

  await page.getByRole('button', { name: 'Privacy' }).click()
  await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible()
  await expect(page.getByText('process files locally', { exact: false })).toBeVisible()
  await expect(page.getByText('nihar.manchikalapudi@gmail.com')).toBeVisible()
})

test('exports a valid PDF containing annotations', async ({ page }) => {
  const r = await buildAndExport(page, PDF_OPTS)
  // %PDF magic bytes
  expect(r.header.slice(0, 4)).toEqual([0x25, 0x50, 0x44, 0x46])
  expect(r.bytes).toBeGreaterThan(800)
  expect(r.fileName).toBe('e2e.pdf')
})

test('exports valid PNG and JPG rasters', async ({ page }) => {
  const png = await buildAndExport(page, { ...PDF_OPTS, format: 'png' })
  // PNG signature 89 50 4E 47
  expect(png.header.slice(0, 4)).toEqual([0x89, 0x50, 0x4e, 0x47])

  const jpg = await buildAndExport(page, { ...PDF_OPTS, format: 'jpg' })
  // JPEG SOI marker FF D8 FF
  expect(jpg.header.slice(0, 3)).toEqual([0xff, 0xd8, 0xff])
})

test('target-size mode tunes output under the ceiling', async ({ page }) => {
  const ceiling = 30 * 1024 // force downscaling of the rendered raster
  const r = await buildAndExport(page, {
    ...PDF_OPTS,
    format: 'jpg',
    sizeMode: 'auto',
    targetBytes: ceiling,
  })
  expect(r.tuning).not.toBeNull()
  expect(r.bytes).toBeLessThanOrEqual(ceiling)
  expect(r.tuning.hitTarget).toBe(true)
})

test('zip toggle bundles the export into a .zip', async ({ page }) => {
  const r = await buildAndExport(page, { ...PDF_OPTS, format: 'png', zip: true })
  // ZIP local file header 50 4B 03 04
  expect(r.header.slice(0, 4)).toEqual([0x50, 0x4b, 0x03, 0x04])
  expect(r.fileName.endsWith('.zip')).toBe(true)
})

test('imports a PNG file through the real importer', async ({ page }) => {
  const added = await page.evaluate(async () => {
    // Make a 320×200 PNG entirely in-browser, then run it through importFiles().
    const c = document.createElement('canvas')
    c.width = 320
    c.height = 200
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#2d9cdb'
    ctx.fillRect(0, 0, 320, 200)
    ctx.fillStyle = '#fff'
    ctx.fillRect(40, 40, 120, 80)
    const blob: Blob = await new Promise((res) => c.toBlob((b) => res(b!), 'image/png'))
    const file = new File([blob], 'pic.png', { type: 'image/png' })
    const doc = await (window as any).__pdfForge.importFiles([file])
    return { pages: doc.pages.length, w: doc.pages[0].width, hasBg: !!doc.pages[0].bg }
  })
  expect(added.pages).toBe(1)
  expect(added.hasBg).toBe(true)
  expect(added.w).toBeGreaterThan(200) // 320px × 0.75 = 240pt
})

test('export button in the UI triggers a download', async ({ page }) => {
  await page.getByRole('button', { name: /Export/i }).first().click()
  await expect(page.getByText('Export & Download')).toBeVisible()
  await page.getByLabel('Export file name').fill('signed waiver final.pdf')
  await expect(page.locator('[aria-label="Final download name"]')).toHaveText('signed waiver final.pdf')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByText('Export & Download').click(),
  ])
  expect(download.suggestedFilename()).toBe('signed waiver final.pdf')
})
