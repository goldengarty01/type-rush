// Profiles and results saved to a JSON file (server mode).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createStore } from '../shared/storeCore.js'

const DIR = process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), 'data')
const FILE = path.join(DIR, 'db.json')

let saveTimer = null
export const store = createStore({
  load() {
    try {
      return JSON.parse(fs.readFileSync(FILE, 'utf8'))
    } catch {
      return null // first run
    }
  },
  save(db) {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      fs.mkdirSync(DIR, { recursive: true })
      const tmp = FILE + '.tmp'
      fs.writeFileSync(tmp, JSON.stringify(db, null, 1))
      fs.renameSync(tmp, FILE)
    }, 200)
  },
})
