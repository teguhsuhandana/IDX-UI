// Jalankan semua tes TypeScript: bundle dengan esbuild (sudah ada dari vite), lalu jalankan dengan node.
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { readdirSync, rmSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
const dir = new URL('.', import.meta.url).pathname
const out = join(dir, '.out')
mkdirSync(out, { recursive: true })
const berkas = readdirSync(dir).filter((f) => f.endsWith('.test.ts'))
let gagal = false
for (const f of berkas) {
  const keluar = join(out, f.replace('.ts', '.cjs'))
  await build({ entryPoints: [join(dir, f)], bundle: true, platform: 'node', format: 'cjs', outfile: keluar, logLevel: 'warning' })
  try {
    execFileSync(process.execPath, [keluar], { stdio: 'inherit' })
  } catch {
    gagal = true
  }
}
rmSync(out, { recursive: true, force: true })
if (gagal) { console.error('\nAda tes TypeScript yang gagal.'); process.exit(1) }
console.log('\nSemua tes TypeScript lulus.')
