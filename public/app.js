import { load, save, Conflict } from './store.js'

const byId = id => document.getElementById(id)
const editor = byId('editor')
const status = byId('status')
const panel = byId('panel')
const picker = byId('picker')
const dialog = byId('dialog')
const replace = byId('replace')
const backup = byId('backup')
let installPrompt
let dirty = false
let writing
let blocked = false
let importingFile = false

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() =>
    byId('offline').hidden = false)
}

window.addEventListener('beforeinstallprompt', event => {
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

function download() {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([editor.value], { type: 'text/plain;charset=utf-8' }))
  link.download = 'document.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
backup.onclick = download
byId('export').onclick = () => {
  panel.hidePopover()
  download()
  editor.focus()
}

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

byId('install').onclick = async () => {
  panel.hidePopover()
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) {
    return ask('Install .TXT', 'You’re already using the installed app.')
  }
  if (installPrompt) {
    const prompt = installPrompt
    installPrompt = null
    await prompt.prompt()
    return
  }
  await ask('Install .TXT', 'On iPhone or iPad, open in Safari and choose Share → Add to Home Screen. On Mac, use Safari’s File → Add to Dock. In Chrome or Edge, look for Install in the browser menu. Installation depends on your browser.')
}

byId('import').onclick = () => {
  panel.hidePopover()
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

try {
  editor.value = await load()
  editor.readOnly = false
  byId('import').disabled = byId('export').disabled = false
  saved()
  editor.focus()
} catch {
  indicate('error', 'Can’t open local storage. Check browser settings and reload.')
}
