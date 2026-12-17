import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { serve } from './server.js'

test('local document', async t => {
  const server = serve(0)
  await once(server, 'listening')
  const url = 'http://localhost:' + server.address().port + '/'
  const profile = await mkdtemp(join(tmpdir(), 'dot-txt-'))
  const launch = () => chromium.launchPersistentContext(profile, {
    channel: 'chrome', acceptDownloads: true, args: ['--disable-os-integration']
  })
  let context
  t.after(async () => {
    await context?.close()
    server.close()
    await rm(profile, { recursive: true, force: true })
  })
  context = await launch()
  let page = context.pages()[0]
  const ready = p => p.waitForSelector('[data-state=saved]')
  const menu = async id => {
    await page.click('#folder')
    await page.click('#' + id)
  }
  const upload = async (data, name = 'file.txt') => {
    await menu('import')
    await page.setInputFiles('#picker', { name, mimeType: 'text/plain', buffer: Buffer.from(data) })
    await page.waitForSelector('dialog[open]')
  }
  const value = () => page.inputValue('textarea')
  const original = 'One 🪴\n  two\n'
  await page.goto(url)
  await ready(page)
  assert.equal(await page.evaluate(() => document.activeElement.id), 'editor')
  await page.keyboard.insertText(original)
  await page.keyboard.type('123456789')
  await ready(page)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.close()
  context = await launch()
  await context.setOffline(true)
  page = context.pages()[0]
  await page.goto(url)
  await ready(page)
  assert.equal(await value(), original + '123456789')
  await page.fill('textarea', original)
  await ready(page)
  await page.reload()
  await ready(page)
  assert.equal(await value(), original)
  await context.setOffline(false)

  await t.test('safe import and portable export', async () => {
    for (const input of ['', 'a\0b', Buffer.from([255]), 'cancel me']) {
      await upload(input)
      assert.equal(await page.isVisible('#replace'), input === 'cancel me')
      await page.click('#cancel')
      assert.equal(await value(), original)
    }
    await upload('hello\r\n世界')
    const pending = page.waitForEvent('download')
    await page.click('#backup')
    assert.equal(await readFile(await (await pending).path(), 'utf8'), original)
    await page.click('#replace')
    await ready(page)
    await page.reload()
    await ready(page)
    assert.equal(await value(), 'hello\n世界')
    const exported = page.waitForEvent('download')
    await menu('export')
    assert.equal(await readFile(await (await exported).path(), 'utf8'), await value())
  })

  await t.test('layout, appearance and installation readiness', async () => {
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 640 })
      await page.click('#folder')
      assert.ok(await page.evaluate(() => {
        const r = document.querySelector('#panel').getBoundingClientRect()
        return r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth
      }))
      await page.keyboard.press('Escape')
    }
    const top = await page.locator('header').boundingBox()
    await page.fill('textarea', 'long line\n'.repeat(200))
    await ready(page)
    assert.ok(await page.locator('textarea').evaluate(el => {
      el.scrollTop = el.scrollHeight
      return el.scrollTop > 0
    }))
    assert.deepEqual(await page.locator('header').boundingBox(), top)
    await page.fill('textarea', '')
    await ready(page)
    await page.reload()
    await ready(page)
    assert.equal(await value(), '')
    const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    await page.emulateMedia({ colorScheme: 'light' })
    const light = await background()
    await page.emulateMedia({ colorScheme: 'dark' })
    assert.notEqual(await background(), light)
    const client = await context.newCDPSession(page)
    assert.deepEqual((await client.send('Page.getInstallabilityErrors')).installabilityErrors, [])
    assert.ok((await client.send('Page.getManifestIcons')).primaryIcon)
    const browser = await context.browser().newBrowserCDPSession()
    const app = { manifestId: url }
    await browser.send('PWA.install', { ...app, installUrlOrBundleUrl: url })
    try {
      const { targetId } = await browser.send('PWA.launch', app)
      assert.ok(targetId)
      await browser.send('Target.closeTarget', { targetId })
    } finally {
      await browser.send('PWA.uninstall', app)
    }
    await menu('install')
    if (await page.isVisible('dialog')) await page.click('#cancel')
  })

  await t.test('stale tabs cannot replace newer text', async () => {
    const other = await context.newPage()
    await other.goto(url)
    await ready(other)
    await other.fill('textarea', 'newer')
    await ready(other)
    await page.fill('textarea', 'stale')
    await page.waitForSelector('[data-state=error]')
    assert.equal(await value(), 'stale')
    await other.reload()
    await ready(other)
    assert.equal(await other.inputValue('textarea'), 'newer')
  })
})
