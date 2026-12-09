// Zips extension/dist into website/public/wellbeing-extension.zip so the website can offer it as a download.
import AdmZip from 'adm-zip'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = resolve(root, 'extension/dist')
const out = resolve(root, 'website/public/wellbeing-extension.zip')

if (!existsSync(dist)) {
  console.error('extension/dist not found. Run "npm run build -w extension" first.')
  process.exit(1)
}
const zip = new AdmZip()
zip.addLocalFolder(dist)
zip.writeZip(out)
console.log('Wrote', out)
