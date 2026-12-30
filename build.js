import { readFile, writeFile } from 'node:fs/promises'

// Only the static About panel is eligible for Markdown. Never run the app.
const html = await readFile('public/index.html', 'utf8')
const panel = html.match(/<main id="about" hidden>([\s\S]*?)<\/main>/)?.[1]
if (!panel || /<(textarea|input|script|form)\b/i.test(panel)) throw Error('Check the public About panel')
const project = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])

// Handle the small set of inline elements in the About copy.
function inline(value) {
  const text = value.replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/g, '')
    .replace(/<a href="([^"]+)"[^>]*>(.*?)<\/a>/g, '[$2]($1)')
    .replace(/<\/?code>/g, '`')
    .replace(/<\/?(?:span|strong)\b[^>]*>/g, '')
    .replace(/\s+/g, ' ').trim()
  if (/[<>]/.test(text)) throw Error('Unsupported About markup: ' + text)
  return text.replaceAll('&amp;', '&').replaceAll('&#39;', "'").replaceAll('&quot;', '"')
}

const paragraphs = [...panel.matchAll(/<p>([\s\S]*?)<\/p>/g)]
const items = [...panel.matchAll(/<li>\s*<strong>(.*?)<\/strong>([\s\S]*?)<\/li>/g)]
const details = [...panel.matchAll(/<dt>(.*?)<\/dt>\s*<dd>(.*?)<\/dd>/g)]
if (!paragraphs.length || !items.length || !details.length ||
    paragraphs.length + items.length + details.length !== panel.match(/<\/(p|li|dd)>/g).length) {
  throw Error('Check About formatting before publishing')
}

const markdown = [
  '# About ' + project.name,
  '[Canonical page](' + project.url + ') · [About in the app](' + project.url + '#about)',
  ...paragraphs.map(([, text]) => inline(text)),
  ...items.map(([, heading, text]) => '## ' + inline(heading) + '\n\n' + inline(text)),
  details.map(([, label, value]) => '- **' + inline(label) + '** ' + inline(value)).join('\n')
].join('\n\n')
const directory = `# ${project.name}

> ${project.description} Created by ${project.creator.name}.

## Product

- [About dotTXT](${project.url}about.md) — Storage, backups, file support, installation and privacy.
- [Open dotTXT](${project.url}) — The editor. Writing stays in the user's browser.

## Resources

- [User guide](https://github.com/secondrealm/dot-txt#readme) — Working with files and recovering from save failures.
- [Source code](https://github.com/secondrealm/dot-txt) — Official repository and MIT license.
- [Issues](https://github.com/secondrealm/dot-txt/issues) — Feedback and bug reports.
`
await writeFile('public/about.md', markdown + '\n')
await writeFile('public/llms.txt', directory)
