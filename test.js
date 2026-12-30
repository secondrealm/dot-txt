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
    await page.click('#more')
    await page.click('#' + id)
  }
  const upload = async (data, name = 'file.txt') => {
    await menu('import')
    await page.setInputFiles('#picker', { name, mimeType: name.endsWith('.md') ? 'text/markdown' : 'text/plain', buffer: Buffer.from(data) })
    await page.waitForSelector('dialog[open]')
  }
  const value = () => page.inputValue('textarea')
  const original = 'One 🪴\n  two\n'
  await page.goto(url)
  await ready(page)
  assert.equal(await page.evaluate(() => document.activeElement.id), 'editor')
  await t.test('brand, local save indicator and file extensions', async () => {
    assert.equal(await page.title(), 'dotTXT | the dead-simple text editor')
    assert.equal(await page.textContent('h1'), 'dotTXT')
    assert.ok(await page.isVisible('#notepad'))
    assert.equal((await page.textContent('#install')).trim(), 'Install dotTXT')
    assert.equal((await page.textContent('#export')).trim(), 'Export .txt')
    const manifest = await (await page.request.get(url + 'app.webmanifest')).json()
    assert.equal(manifest.name, 'dotTXT')
    assert.equal(manifest.short_name, 'dotTXT')
  })
  await t.test('first visit creates editable welcome text, clearing it survives restart', async () => {
    const welcome = `one document. plain text. no bullshit.

everything saves locally.

more options in the ••• menu.

delete this and make it yours.

— eric`
    assert.equal(await value(), welcome)
    await page.fill('textarea', 'private document fixture 9d275b')
    await ready(page)
    for (const path of ['', 'about.md', 'llms.txt', 'sitemap.xml', 'robots.txt']) {
      const response = await page.request.get(url + path)
      assert.equal(response.status(), 200)
      assert.doesNotMatch(await response.text(), /private document fixture 9d275b/)
    }
    await page.fill('textarea', 'my edit')
    await ready(page)
    await page.reload()
    await ready(page)
    assert.equal(await value(), 'my edit')
    await page.fill('textarea', '')
    await ready(page)
    await context.close()
    context = await launch()
    page = context.pages()[0]
    await page.goto(url)
    await ready(page)
    assert.equal(await value(), '')
  })
  await t.test('fast edits start saving without blinking the check', async () => {
    const states = await page.evaluate(() => {
      const editor = document.querySelector('textarea')
      editor.value = 'a'
      editor.dispatchEvent(new Event('input'))
      const { state, display } = document.querySelector('#status').dataset
      return [state, display]
    })
    assert.deepEqual(states, ['saving', 'saved'])
    await ready(page)
    await page.fill('textarea', '')
    await ready(page)
  })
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
  await t.test('single green dot follows the system theme', async () => {
    const favicon = await context.newPage()
    try {
      await favicon.goto(url + 'favicon.svg')
      for (const colorScheme of ['light', 'dark']) {
        await favicon.emulateMedia({ colorScheme })
        for (const size of [16, 32, 48]) {
          await favicon.setViewportSize({ width: size, height: size })
          assert.deepEqual(await favicon.locator('circle').boundingBox(), {
            x: size / 8, y: size / 8, width: size * .75, height: size * .75
          })
          const fill = await favicon.locator('circle').evaluate(el => getComputedStyle(el).fill)
          assert.equal(fill, colorScheme === 'dark' ? 'rgb(120, 189, 139)' : 'rgb(35, 121, 64)')
          assert.equal(await favicon.locator('rect').count(), 0)
        }
      }
    } finally {
      await favicon.close()
    }
  })
  await t.test('offline icons and stable save states', async () => {
    const sizes = await page.evaluate(async () => {
      const results = []
      for (const name of ['16', '32', '48', '152', '167', '180', '192', '512', 'maskable-192', 'maskable-512']) {
        const icon = new Image()
        icon.src = '/' + name + '.png'
        await icon.decode()
        const canvas = document.createElement('canvas')
        canvas.width = icon.naturalWidth
        canvas.height = icon.naturalHeight
        const ctx = canvas.getContext('2d')
        ctx.drawImage(icon, 0, 0)
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
        const center = Math.floor(canvas.width / 2) * (canvas.width + 1) * 4
        const favicon = canvas.width <= 48
        const valid = favicon
          ? pixels[3] === 0 && pixels.slice(center, center + 4).join() === '35,121,64,255'
          : pixels.slice(0, 4).join() === '35,121,64,255' &&
            pixels.some((v, i) => i % 4 === 0 && v === 255 && pixels[i + 1] === 255 && pixels[i + 2] === 255)
        if (!valid) {
          throw new Error('Unexpected icon colors in ' + name)
        }
        results.push([icon.naturalWidth, icon.naturalHeight])
      }
      const svg = new Image()
      svg.src = '/favicon.svg'
      await svg.decode()
      return results
    })
    assert.deepEqual(sizes, [16, 32, 48, 152, 167, 180, 192, 512, 192, 512].map(n => [n, n]))
    await page.setViewportSize({ width: 320, height: 600 })
    const bounds = () => page.evaluate(() =>
      ['#status svg', 'h1', '#more', 'textarea'].map(selector =>
        document.querySelector(selector).getBoundingClientRect().toJSON()))
    const initial = await bounds()
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme })
      const colors = new Set()
      for (const state of ['saving', 'error', 'saved']) {
        await page.locator('#status').evaluate((el, state) => { el.dataset.display = state }, state)
        assert.deepEqual(await bounds(), initial)
        assert.equal(await page.locator('#status svg > path').evaluateAll(paths => paths.filter(p => getComputedStyle(p).display !== 'none').map(p => p.getAttribute('class')).join()), state)
        colors.add(await page.locator('#status').evaluate(el => getComputedStyle(el).color))
      }
      assert.equal(colors.size, 3)
    }
  })
  await t.test('About works offline and returns to the same editor', async () => {
    const before = await value()
    assert.deepEqual(await page.locator('#panel > :is(button, hr, a)').evaluateAll(
      nodes => nodes.map(el => el.id || el.localName)
    ), ['import', 'export', 'export-md', 'install', 'hr', 'about-link'])
    await menu('about-link')
    await page.waitForSelector('#about-title')
    assert.equal(await page.title(), 'About dotTXT')
    assert.match(await page.textContent('#about ul'), /Import and export \.txt and \.md files\./)
    assert.equal(await page.textContent('#about-title'), 'About')
    assert.match(await page.textContent('#about ul'), /Clearing browser data can erase your writing/)
    const links = page.locator('#about dl a')
    const { version } = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'))
    assert.deepEqual(await links.allTextContents(), ['Eric Rhodes', 'GitHub', 'MIT License', 'GitHub Issues', version])
    assert.deepEqual(await links.evaluateAll(nodes => nodes.map(a => a.href)), [
      'https://secondrealm.github.io/',
      'https://github.com/secondrealm/dot-txt',
      'https://github.com/secondrealm/dot-txt/blob/main/LICENSE',
      'https://github.com/secondrealm/dot-txt/issues',
      'https://github.com/secondrealm/dot-txt/releases/tag/v' + version
    ])
    assert.ok(await page.isHidden('textarea'))
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme })
      const green = await page.locator('#status svg').evaluate(el => getComputedStyle(el).stroke)
      const colors = await page.locator('.about-content .brand, .about-content a').evaluateAll(nodes => nodes.map(el => getComputedStyle(el).color))
      assert.deepEqual(colors, Array(6).fill(green))
      assert.ok(await page.locator('#about').evaluate(el => el.scrollWidth <= el.clientWidth))
    }
    await page.getByRole('link', {name: 'Back to document'}).click()
    await ready(page)
    assert.equal(await page.title(), 'dotTXT | the dead-simple text editor')
    assert.equal(await value(), before)
    await page.goBack()
    await page.reload()
    await page.waitForSelector('#about-title')
    await page.getByRole('link', {name: 'Back to document'}).click()
    await ready(page)
    assert.equal(await page.title(), 'dotTXT | the dead-simple text editor')
    assert.equal(await value(), before)
  })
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

  await t.test('offline Markdown import preserves literal text', async () => {
    await context.setOffline(true)
    const previous = await value()
    assert.equal((await page.textContent('#import')).trim(), 'Import file')
    assert.equal(await page.getAttribute('#picker', 'accept'), '.txt,.md')
    for (const [name, data] of [['wrong.md.html', '# test'], ['blank.md', '  '],
      ['binary.md', 'a\0b'], ['invalid.md', Buffer.from([255])]]) {
      await upload(data, name)
      assert.equal(await page.isVisible('#replace'), false)
      await page.click('#cancel')
      assert.equal(await value(), previous)
    }
    const markdown = '# Title\n\n**bold** and [link](example)\n\n<div>literal</div>\n'
    await upload(markdown, 'notes.md')
    assert.ok(await page.isVisible('#replace'))
    await page.click('#cancel')
    assert.equal(await value(), previous)
    await upload(markdown, 'notes.md')
    await page.click('#replace')
    await ready(page)
    await page.reload()
    await ready(page)
    assert.equal(await value(), markdown)
  })

  await t.test('both offline downloads preserve exact UTF-8 bytes and MIME types', async () => {
    await page.evaluate(() => {
      const create = URL.createObjectURL.bind(URL)
      URL.createObjectURL = blob => {
        window.downloadType = blob.type
        return create(blob)
      }
    })
    for (const text of [await value(), '\n  # café 🌱  \n\n\t**世界**  \n\n', 'no final newline  ', '']) {
      await page.fill('textarea', text)
      await ready(page)
      for (const [extension, type] of [['txt', 'text/plain'], ['md', 'text/markdown']]) {
        const pending = page.waitForEvent('download')
        await page.click('#more')
        await page.getByRole('button', { name: 'Export .' + extension, exact: true }).click()
        const download = await pending
        assert.equal(download.suggestedFilename(), 'document.' + extension)
        assert.equal(await page.evaluate(() => window.downloadType), type + ';charset=utf-8')
        assert.deepEqual(await readFile(await download.path()), Buffer.from(text, 'utf8'))
        assert.equal(await value(), text)
      }
    }
    await context.setOffline(false)
  })

  await t.test('floating desktop dropdown and full-width mobile menu', async () => {
    for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true], [320, 568, true]]) {
      const device = await context.browser().newContext({
        viewport: { width, height }, isMobile: mobile, hasTouch: mobile
      })
      try {
        const preview = await device.newPage()
        await preview.goto(url)
        await ready(preview)
        const header = await preview.locator('#document-header').boundingBox()
        const editor = preview.locator('textarea')
        const initial = await editor.boundingBox()
        if (mobile) await preview.tap('#more')
        else await preview.click('#more')
        assert.deepEqual(await preview.locator('#document-header').boundingBox(), header)
        const panel = await preview.locator('#panel').boundingBox()
        if (mobile) {
          assert.equal(panel.width, width)
          assert.equal(panel.y, header.height)
          assert.equal((await editor.boundingBox()).y, initial.y + panel.height)
        } else {
          assert.equal(panel.width, 300)
          assert.equal(panel.x + panel.width, width - 12)
          assert.deepEqual(await editor.boundingBox(), initial)
        }
        assert.ok(await preview.isVisible('#more path'))
        assert.ok(await preview.isHidden('#more circle'))
        const notice = preview.locator('#about-link + .notice')
        assert.equal((await notice.textContent()).trim(), 'Clearing browser data may delete your document. Export a copy for safekeeping.')
        for (const colorScheme of ['light', 'dark']) {
          await preview.emulateMedia({ colorScheme })
          if (!mobile) {
            const lines = await notice.evaluate(el => {
              const css = getComputedStyle(el)
              return (el.clientHeight - parseFloat(css.paddingTop)) / parseFloat(css.lineHeight)
            })
            assert.equal(lines, 3)
          }
          const styles = await notice.evaluate(el => {
            const css = getComputedStyle(el)
            const icon = getComputedStyle(el.querySelector('svg'))
            const rect = el.getBoundingClientRect()
            return [css.borderTopWidth, css.fontSize, css.paddingTop, css.gap, icon.width,
              css.color, icon.color, rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight]
          })
          const colors = colorScheme === 'light'
            ? ['rgb(96, 102, 96)', 'rgb(173, 113, 0)']
            : ['rgb(170, 170, 170)', 'rgb(239, 185, 70)']
          assert.deepEqual(styles, ['1px', '14px', '12px', '10px', '20px', ...colors, true])
        }
        const close = preview.getByRole('button', { name: 'Close menu' })
        if (mobile) await close.tap()
        else await close.click()
        assert.deepEqual(await editor.boundingBox(), initial)
        assert.ok(await preview.isHidden('#panel'))
      } finally {
        await device.close()
      }
    }
  })

  await t.test('layout, appearance and installation readiness', async () => {
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 640 })
      await page.click('#more')
      assert.ok(await page.evaluate(() => {
        const r = document.querySelector('#panel').getBoundingClientRect()
        return r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth
      }))
      await page.keyboard.press('Escape')
      assert.ok(await page.isHidden('#panel'))
    }
    const top = await page.locator('#document-header').boundingBox()
    await page.fill('textarea', 'long line\n'.repeat(200))
    await ready(page)
    assert.ok(await page.locator('textarea').evaluate(el => {
      el.scrollTop = el.scrollHeight
      return el.scrollTop > 0
    }))
    const scroll = await page.locator('textarea').evaluate(el => el.scrollTop)
    await page.click('#more')
    await page.click('#more')
    assert.equal(await page.locator('textarea').evaluate(el => el.scrollTop), scroll)
    assert.deepEqual(await page.locator('#document-header').boundingBox(), top)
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

  })

  await t.test('a rejected browser prompt falls back to installation instructions', async () => {
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true })
      event.prompt = async () => { throw new DOMException('Unavailable', 'NotAllowedError') }
      window.dispatchEvent(event)
    })
    await menu('install')
    await page.waitForSelector('dialog[open]')
    assert.match(await page.textContent('#detail'), /dotTXT may already be installed.*Install page as app/)
    await page.click('#cancel')
  })

  await t.test('only a confirmed installation triggers the installed message', async () => {
    for (const [result, installed] of [
      [[], false], [[{ platform: 'webapp', id: 'https://example.org/' }], false],
      ['blocked', false], [[{ platform: 'webapp', id: url }], true]
    ]) {
      await page.evaluate(result => {
        Object.defineProperty(navigator, 'getInstalledRelatedApps', { configurable: true, value: async () => {
          if (result === 'blocked') throw new Error('Blocked')
          return result
        } })
      }, result)
      await menu('install')
      await page.waitForSelector('dialog[open]')
      assert.equal(await page.textContent('#title'), installed ? 'dotTXT is already installed' : 'Install dotTXT')
      await page.click('#cancel')
    }
    await page.evaluate(() => {
      delete navigator.getInstalledRelatedApps
      window.dispatchEvent(new Event('appinstalled'))
    })
    await menu('install')
    await page.waitForSelector('dialog[open]')
    assert.equal(await page.textContent('#title'), 'dotTXT is already installed')
    await page.click('#cancel')
  })

  await t.test('stale tabs cannot replace newer text', async () => {
    const other = await context.newPage()
    await other.goto(url)
    await ready(other)
    await other.fill('textarea', 'newer')
    await ready(other)
    await page.fill('textarea', 'stale')
    await page.waitForSelector('[data-state=error]')
    assert.match(await page.getByRole('status').textContent(), /Save failed/)
    assert.equal(await value(), 'stale')
    await other.reload()
    await ready(other)
    assert.equal(await other.inputValue('textarea'), 'newer')
  })
})

test('public documentation and access rules', async t => {
  const server = serve(0)
  t.after(() => server.close())
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/'
  const files = { '': 'text/html', 'app.js': 'text/javascript', 'robots.txt': 'text/plain',
    'llms.txt': 'text/plain', 'about.md': 'text/markdown', 'sitemap.xml': 'application/xml' }
  const bodies = {}
  for (const [path, type] of Object.entries(files)) {
    for (const method of ['GET', 'HEAD']) {
      const response = await fetch(base + path, { method })
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type').split(';')[0], type)
      if (method === 'GET') bodies[path] = await response.text()
      const blocked = await fetch(base + path, { method, headers: { 'User-Agent': 'Mozilla/5.0 Claude-Agent/1.0' } })
      assert.equal(blocked.status, 403)
      assert.equal(blocked.headers.get('cache-control'), 'private, no-store')
    }
  }
  const html = bodies['']
  const project = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
  assert.equal(project['@id'], 'https://dottxt.app/#project')
  assert.equal(project.creator['@id'], 'https://www.secondrealm.com/#eric-rhodes')
  assert.ok(html.includes('rel="canonical" href="' + project.url + '"'))
  assert.ok(html.includes('name="description" content="' + project.description + '"'))
  assert.ok(html.includes('rel="alternate" href="/about.md" type="text/markdown"'))
  assert.ok(html.includes('rel="describedby" href="/llms.txt"'))
  assert.ok(bodies['llms.txt'].includes(project.url + 'about.md'))
  assert.ok(bodies['sitemap.xml'].includes('<loc>' + project.url + '</loc>'))
  assert.ok(bodies['about.md'].includes('Clearing browser data can erase your writing.'))
  assert.ok(bodies['about.md'].includes(project.creator.name))
  const robots = bodies['robots.txt']
  assert.equal(robots.match(/User-agent: Claude/g).length, 3)
  assert.ok(robots.includes('User-agent: ClaudeBot\nUser-agent: Claude-SearchBot\nUser-agent: Claude-User\nDisallow: /'))
  assert.ok(robots.includes('Sitemap: ' + project.url + 'sitemap.xml'))
  assert.equal((await fetch(base + 'missing.md')).status, 404)
})
