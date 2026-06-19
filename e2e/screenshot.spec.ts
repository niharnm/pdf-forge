import { test } from '@playwright/test'

test('capture UI screenshot', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.waitForFunction(() => !!(window as any).__pdfForge)
  await page.evaluate(() => {
    const st = (window as any).__pdfForge.store.getState()
    st.newBlankDocument(612, 792)
    const mk = (o: any) => st.addObject(o)
    mk({ id: 's1', page: 0, type: 'path', points: [{ x: 90, y: 120 }, { x: 160, y: 90 }, { x: 230, y: 150 }, { x: 300, y: 100 }], stroke: '#ff4747', width: 5, opacity: 1, rotation: 0 })
    mk({ id: 's2', page: 0, type: 'highlight', points: [{ x: 90, y: 230 }, { x: 360, y: 230 }], stroke: '#ffe14d', width: 22, opacity: 0.4, rotation: 0 })
    mk({ id: 's3', page: 0, type: 'rect', x: 90, y: 300, w: 200, h: 120, stroke: '#1f6feb', fill: null, width: 4, opacity: 1, rotation: 0 })
    mk({ id: 's4', page: 0, type: 'ellipse', x: 330, y: 300, w: 180, h: 120, stroke: '#37d67a', fill: '#37d67a', width: 3, opacity: 0.35, rotation: 0 })
    mk({ id: 's5', page: 0, type: 'arrow', x1: 110, y1: 480, x2: 360, y2: 560, stroke: '#ff6b3d', width: 4, opacity: 1, rotation: 0 })
    mk({ id: 's6', page: 0, type: 'text', x: 90, y: 600, w: 420, text: 'PDF Forge — draw, annotate & export anything.', color: '#111111', fontSize: 30, bold: true, italic: false, align: 'left', opacity: 1, rotation: 0 })
    st.duplicatePage(0)
    st.setCurrent(0)
    st.selectOne('s3')
  })
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'docs/screenshot.png', fullPage: false })
})
