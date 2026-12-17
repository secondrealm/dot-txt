import { chromium } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'

const icon = await readFile('public/favicon.svg', 'utf8')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ colorScheme: 'light' })
  for (const size of [16, 32, 48, 152, 167, 180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent('<body style="margin:0">' + icon)
    const apple = [152, 167, 180].includes(size)
    if (!apple) await page.screenshot({ path: 'public/' + size + '.png', omitBackground: true })
    // Apple touch and maskable icons need an opaque tile.
    if (apple || size >= 192) {
      await page.evaluate(() => { document.body.style.background = '#f8f9f7' })
      await page.screenshot({ path: 'public/' + (apple ? '' : 'maskable-') + size + '.png' })
    }
  }
} finally {
  await browser.close()
}

// ICO directory followed by the three embedded PNG images.
const images = await Promise.all([16, 32, 48].map(n => readFile('public/' + n + '.png')))
const header = Buffer.alloc(6 + 16 * images.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(images.length, 4)
let offset = header.length
images.forEach((image, i) => {
  const entry = 6 + i * 16
  header[entry] = header[entry + 1] = image.readUInt32BE(16)
  header.writeUInt16LE(1, entry + 4)
  header.writeUInt16LE(32, entry + 6)
  header.writeUInt32LE(image.length, entry + 8)
  header.writeUInt32LE(offset, entry + 12)
  offset += image.length
})
await writeFile('public/favicon.ico', Buffer.concat([header, ...images]))
