import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

let server
let browser

before(async () => {
  server = await preview({ logLevel: 'silent', preview: { host: '127.0.0.1', port: 0 } })
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
})

after(async () => {
  await browser?.close()
  await server?.close()
})

async function simulator(t, viewport, touch = false) {
  const page = await browser.newPage({ viewport, isMobile: touch, hasTouch: touch })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('canvas[data-phase="tunnel"]', { timeout: 60000 })
  return page
}

async function checkRenderer(page) {
  const status = await page.locator('canvas').evaluate(canvas => {
    const gl = canvas.getContext('webgl2')
    return { lost: gl.isContextLost(), error: gl.getError() }
  })
  assert.deepEqual(status, { lost: false, error: 0 })
}

async function checkPicker(page) {
  const menu = page.getByRole('listbox')
  await menu.waitFor()
  await menu.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)))
  const popup = await menu.boundingBox()
  const field = await page.getByRole('combobox').boundingBox()
  const gap = Math.max(popup.y - field.y - field.height, field.y - popup.y - popup.height)
  assert.equal(popup.width, field.width)
  assert.equal(popup.x, field.x)
  assert.equal(gap, 8)
  assert.ok(popup.y >= 0 && popup.y + popup.height <= page.viewportSize().height)
  assert.equal(await menu.getByRole('option').count(), 3)
}

test('edit a fold, fly, inspect the landing and keep the record after reload', async t => {
  const page = await simulator(t, { width: 1440, height: 900 })
  const button = name => page.getByRole('button', { name, exact: true })
  await button('Needle Dart').click()
  await page.getByRole('slider', { name: 'Dihedral' }).press('ArrowRight')
  assert.equal(await page.getByLabel('Dihedral', { exact: true }).inputValue(), '5')
  await button('Flow + L/D Vectors').click()
  assert.equal(await button('Flow + L/D Vectors').getAttribute('aria-pressed'), 'true')
  await button('Restore default settings').click()
  const stock = page.getByRole('combobox', { name: 'Paper stock' })
  const box = await stock.boundingBox()
  assert.deepEqual([box.width, box.height], [234, 36])
  await stock.click()
  await checkPicker(page)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  assert.match(await stock.innerText(), /Copy paper/)
  await stock.press('ArrowDown')
  await page.keyboard.press('Space')
  assert.match(await stock.innerText(), /Heavyweight/)
  assert.equal(await button('Thermal Glider').getAttribute('aria-pressed'), 'false')
  await button('Thermal Glider').click()
  await checkRenderer(page)

  await page.keyboard.press('Space')
  await page.waitForSelector('canvas[data-phase="release"]')
  await page.waitForSelector('canvas[data-phase="flight"]')
  assert.ok(await button('Free orbit').isDisabled())
  await button('Side telemetry').click()
  await page.getByText('Pitch', { exact: true }).waitFor()
  await checkRenderer(page)
  await page.getByText('New personal best').waitFor({ timeout: 60000 })
  assert.equal(await button('Free orbit').getAttribute('aria-pressed'), 'true')
  assert.match(await page.locator('.result strong').innerText(), /32\.87 m/)
  assert.match(await page.locator('.result').innerText(), /5\.39\s*m/)
  await page.keyboard.press('r')
  await page.getByRole('button', { name: /Launch/ }).waitFor()
  assert.equal(await button('Thermal Glider').getAttribute('aria-pressed'), 'true')
  await page.reload()
  await page.getByText('32.87 m', { exact: true }).waitFor({ timeout: 60000 })
  await checkRenderer(page)
})

test('pick a stock by touch, rotate the device and return with the edit intact', async t => {
  const page = await simulator(t, { width: 390, height: 844 }, true)
  await page.getByRole('button', { name: 'Thermal Glider' }).tap()
  const stock = page.getByRole('combobox')
  await stock.tap()
  await checkPicker(page)
  await page.getByRole('option', { name: /Cardstock/ }).tap()
  assert.match(await stock.innerText(), /Cardstock/)
  await page.setViewportSize({ width: 568, height: 320 })
  await stock.tap()
  await checkPicker(page)
  await page.getByRole('option', { name: /Heavyweight/ }).tap()
  await page.getByRole('button', { name: /Launch/ }).tap()
  await page.waitForSelector('canvas[data-phase="flight"]')
  await page.getByRole('button', { name: /Back to tunnel/ }).tap()
  await page.waitForSelector('canvas[data-phase="tunnel"]')
  assert.match(await stock.innerText(), /Heavyweight/)
  await checkRenderer(page)
})
