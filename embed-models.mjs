// Writes src/lib/embedded-models.js with every .glb as base64 (used by `npm run build:embed`).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const dir = new URL('./public/models/', import.meta.url)
const out = {}
for (const f of readdirSync(dir)) if (f.endsWith('.glb')) out[f.replace('.glb', '')] = readFileSync(new URL(f, dir)).toString('base64')
writeFileSync(new URL('./src/lib/embedded-models.js', import.meta.url), `export default ${JSON.stringify(out)}\n`)
console.log('embedded', Object.keys(out).length, 'models')
