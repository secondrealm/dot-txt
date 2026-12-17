import { chromium } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'

// Source the outline directly from the status icon.
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const html = await readFile('public/index.html', 'utf8')
  const outline = html.match(/<g id="notepad">([\s\S]*?)<\/g>/)[1]
  function icon(scale) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28">
  <rect width="28" height="28" fill="#f8f9f7"/>
  <g transform="translate(14 14) scale(${scale}) translate(-14 -14)"
     fill="none" stroke="#343a36" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${outline.trim()}
    <path d="M9 19h10"/>
  </g>
</svg>\n`
  }
  await writeFile('public/notepad.svg', icon(1))
  for (const size of [16, 32, 180, 192, 512]) {
    for (const maskable of size >= 192 ? [false, true] : [false]) {
      // Keep the entire maskable outline inside the central 80% circle.
      const scale = maskable ? 0.67 : size === 180 ? 0.78 : size < 48 ? 1 : 0.86
      await page.setViewportSize({ width: size, height: size })
      await page.setContent('<body style="margin:0">' + icon(scale))
      await page.screenshot({ path: 'public/' + (maskable ? 'maskable-' : '') + size + '.png' })
    }
  }
} finally {
  await browser.close()
}
