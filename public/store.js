let db
let revision = 0
const key = 'text'

const welcome = [
  'welcome to .txt.',
  'i wanted a dead-simple place to put whatever was on my mind without turning every thought into something i had to do.',
  'so i built one.',
  'no folders. no formatting. no accounts. no cloud. just one plain-text document that saves automatically on your device and works offline.',
  'clearing your browser data may delete your writing, so export a copy every now and then if it matters to you.',
  'delete this text and make it yours.',
  '— eric'
].join('\n\n\n\n')

export async function load() {
  db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('dot-txt', 1)
    request.onupgradeneeded = event => {
      // Only a brand-new database gets starter text. Empty text is a saved edit.
      if (event.oldVersion === 0) {
        const store = request.result.createObjectStore('document')
        store.add({ text: welcome, revision: 1 }, key)
      }
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  return new Promise((resolve, reject) => {
    const request = db.transaction('document').objectStore('document').get(key)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const row = request.result
      if (row === undefined) return resolve('')
      if (!Number.isSafeInteger(row.revision) || typeof row.text !== 'string') {
        return reject(new Error('Unreadable document'))
      }
      revision = row.revision
      resolve(row.text)
    }
  })
}

export class Conflict extends Error {}

// Compare and replace inside the same transaction, including across tabs.
export function save(text) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('document', 'readwrite', { durability: 'strict' })
    const store = tx.objectStore('document')
    const request = store.get(key)
    let conflict = false
    tx.onabort = () => reject(conflict ? new Conflict() : tx.error)
    tx.oncomplete = () => {
      revision++
      resolve()
    }
    request.onsuccess = () => {
      const row = request.result
      if ((row === undefined ? 0 : row.revision) !== revision) {
        conflict = true
        tx.abort()
        return
      }
      store.put({ text, revision: revision + 1 }, key)
    }
  })
}
