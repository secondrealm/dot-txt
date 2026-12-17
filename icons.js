import { chromium } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'

// Fixed 17-unit advance. Center the ink bounds, including the square period.
const letters = 'M19 55h6v6h-6z M30 39h16v4.5h-5.5V61h-5V43.5h-5.5z ' +
  'M46 39h5.5l3 6.8 3-6.8H63l-5.6 10.7L63.3 61h-5.6l-3.2-7.3-3.2 7.3h-5.6l5.9-11.3z ' +
  'M65 39h16v4.5h-5.5V61h-5V43.5h-5.5z'
// Widen the wordmark and snap strokes to the pixel grid at favicon sizes.
const tiny = 'M0 9h2v2H0z M3 5h4v1H5.7v5H4.3V6H3z ' +
  'M7.25 5h1.5l.8 1.9.8-1.9h1.4l-1.5 3 1.5 3h-1.5l-.8-1.9-.8 1.9h-1.4l1.5-3z M12 5h4v1h-1.3v5h-1.4V6H12z'

function icon(size, adaptive = false) {
  const small = size <= 32
  const box = small ? 16 : 100
  const theme = adaptive ? `<style>
    @media (prefers-color-scheme: dark) { rect { fill: #f5f4f1 } path { fill: #191919 } }
    @media (max-width: 32px) { #regular { display: none } #small { display: inline } }
  </style>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}">
  <title>.TXT</title>
  ${theme}
  <rect width="100%" height="100%" fill="#191919"/>
  <path id="regular" fill="#fff" d="${small ? tiny : letters}"/>
  ${adaptive ? `<path id="small" display="none" transform="scale(6.25)" fill="#fff" d="${tiny}"/>` : ''}
</svg>\n`
}

await writeFile('public/favicon.svg', icon(100, true))
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  for (const size of [16, 32, 48, 152, 167, 180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent('<body style="margin:0">' + icon(size))
    const png = await page.screenshot({ path: 'public/' + size + '.png' })
    // The entire wordmark fits inside the central maskable safe circle.
    if (size >= 192) await writeFile('public/maskable-' + size + '.png', png)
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
