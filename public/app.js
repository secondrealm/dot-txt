import { load, save, Conflict } from './store.js'

const editorTitle = document.title
const byId = id => document.getElementById(id)
const editor = byId('editor')
const status = byId('status')
const panel = byId('panel')
const more = byId('more')
const picker = byId('picker')
const dialog = byId('dialog')
const replace = byId('replace')
const backup = byId('backup')
let installPrompt
let installedThisVisit = false
let dirty = false
let writing
let blocked = false
let importingFile = false

function setMenu(open) {
  panel.hidden = !open
  more.setAttribute('aria-expanded', String(open))
  more.setAttribute('aria-label', open ? 'Close menu' : 'More options')
  if (open) {
    more.focus({ preventScroll: true })
    panel.scrollTop = 0
  }
}

more.onclick = () => setMenu(panel.hidden)
document.addEventListener('click', event => {
  if (!panel.hidden && !panel.contains(event.target) && !more.contains(event.target)) setMenu(false)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) {
    setMenu(false)
    more.focus({ preventScroll: true })
  }
})
editor.addEventListener('focus', () => {
  if (!panel.hidden) setMenu(false)
})

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() =>
    byId('offline').hidden = false)
}

window.addEventListener('appinstalled', () => {
  installedThisVisit = true
  installPrompt = null
})

window.addEventListener('beforeinstallprompt', event => {
  installedThisVisit = false
  event.preventDefault()
  installPrompt = event
})

let pendingIndicator
function indicate(state, message) {
  status.dataset.state = state
  status.title = message
  clearTimeout(pendingIndicator)
  const show = () => {
    status.dataset.display = state
    const label = byId('message')
    if (label.textContent !== message) label.textContent = message
  }
  // Only delay the visual change and announcement, never the write.
  if (state === 'saving' && status.dataset.display === 'saved') {
    pendingIndicator = setTimeout(show, 250)
  } else {
    show()
  }
}

function saved() {
  indicate('saved', 'Saved. All changes saved locally.')
}

function failure(error) {
  if (error instanceof Conflict) {
    blocked = true
    indicate('error', 'Save failed. Another tab edited this text. Export before reloading.')
  } else {
    indicate('error', 'Save failed. Export your text for a backup.')
  }
}

// Start immediately. While a write is pending, keep only the latest edit.
async function flush() {
  indicate('saving', 'Saving. Changes are being saved locally.')
  try {
    while (dirty) {
      const snapshot = editor.value
      await save(snapshot)
      dirty = snapshot !== editor.value
    }
    saved()
  } catch (error) {
    failure(error)
  } finally {
    writing = null
  }
}

editor.oninput = () => {
  dirty = true
  if (!blocked && !writing) writing = flush()
}
window.addEventListener('beforeunload', event => {
  if (dirty || importingFile) {
    event.preventDefault()
    event.returnValue = true
  }
})

function download(extension) {
  const type = extension === 'md' ? 'text/markdown' : 'text/plain'
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([editor.value], { type: type + ';charset=utf-8' }))
  link.download = 'document.' + extension
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
backup.onclick = () => download('txt')
function exportFile(extension) {
  setMenu(false)
  download(extension)
  editor.focus()
}
byId('export').onclick = () => exportFile('txt')
byId('export-md').onclick = () => exportFile('md')

function ask(title, message, importing = false) {
  byId('title').textContent = title
  byId('detail').textContent = message
  replace.hidden = !importing
  backup.hidden = !importing || !editor.value
  byId('cancel').textContent = importing ? 'Cancel' : 'Close'
  dialog.returnValue = ''
  return new Promise(resolve => {
    replace.onclick = () => {
      importingFile = true
      indicate('saving', 'Saving. Changes are being saved locally.')
    }
    dialog.onclose = () => {
      editor.focus()
      resolve(dialog.returnValue === 'replace')
    }
    dialog.showModal()
  })
}

async function isInstalled() {
  try {
    const apps = await navigator.getInstalledRelatedApps?.()
    return apps?.some(app => app.platform === 'webapp' &&
      (app.id === location.origin + '/' || app.url === document.querySelector('link[rel=manifest]').href))
  } catch {
    // A blocked or unsupported check leaves the installation state unknown.
    return false
  }
}

byId('install').onclick = async () => {
  setMenu(false)
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) {
    return ask('dotTXT is already installed', 'You’re using the installed app.')
  }
  // Keep prompt() inside the user gesture, before any asynchronous check.
  if (installPrompt) {
    const prompt = installPrompt
    installPrompt = null
    try {
      await prompt.prompt()
      return
    } catch {
      // A stale prompt can fail if the app was installed in another tab.
    }
  }
  const installed = installedThisVisit || await isInstalled()
  if (dialog.open || !byId('about').hidden) return
  if (installed) {
    return ask('dotTXT is already installed', 'Open dotTXT from your apps or home screen.')
  }
  return ask('Install dotTXT', 'dotTXT may already be installed. Check your apps or home screen first. If it’s missing, choose Install or Install page as app from your browser menu. In Safari, use Share → Add to Home Screen on iPhone or iPad, or File → Add to Dock on Mac.')
}

byId('import').onclick = () => {
  setMenu(false)
  picker.click()
}

picker.onchange = async () => {
  const file = picker.files[0]
  picker.value = ''
  if (!file) return
  let text
  try {
    if (!/\.(?:txt|md)$/i.test(file.name)) throw Error()
    const bytes = await file.arrayBuffer()
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n?/g, '\n')
    if (!text.trim() || text.includes('\0')) throw Error()
  } catch {
    return ask('Couldn’t import', 'Choose a nonempty UTF-8 .txt or .md file. Your document hasn’t changed.')
  }
  editor.readOnly = true
  try {
    await writing
    if (dirty || blocked) {
      return ask('Couldn’t import', 'Export your unsaved text before reloading and trying again.')
    }
    const warning = editor.value ? 'This replaces all current text. Export a backup first if you want to keep it.' : 'This will become your document.'
    if (!await ask('Import “' + file.name + '”?', warning, true)) return
    indicate('saving', 'Saving. Changes are being saved locally.')
    await save(text)
    editor.value = text
    editor.setSelectionRange(0, 0)
    editor.scrollTop = 0
    saved()
  } catch (error) {
    if (error instanceof Conflict) failure(error)
    else indicate('error', 'Import failed. Your document hasn’t changed.')
  } finally {
    importingFile = false
    editor.readOnly = false
  }
}

// Keep the editor mounted so About preserves unsaved text and undo history.
function showPage() {
  const about = location.hash === '#about'
  setMenu(false)
  byId('document-header').hidden = editor.hidden = about
  byId('about').hidden = !about
  document.title = about ? 'About dotTXT' : editorTitle
  if (about) {
    byId('about').scrollTop = 0
    byId('about-title').focus({ preventScroll: true })
  } else {
    editor.focus()
  }
}

window.addEventListener('hashchange', showPage)
showPage()

try {
  editor.value = await load()
  editor.readOnly = false
  byId('import').disabled = byId('export').disabled = byId('export-md').disabled = false
  saved()
  if (panel.hidden) editor.focus()
} catch {
  indicate('error', 'Can’t open local storage. Check browser settings and reload.')
}
