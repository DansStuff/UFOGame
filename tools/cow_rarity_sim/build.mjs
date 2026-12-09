// Builds tools/cow_rarity_sim.html: one self-contained page that bundles sim.ts with the scene's own
// src/abduction/constants.ts and rarity.ts. Rebuild after changing COW_TYPES or the rarity code:
//   npm run cow-sim
import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')
const out = join(here, '..', 'cow_rarity_sim.html')

function gitInfo() {
  try {
    const commit = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim()
    const dirty = execSync('git status --porcelain -- src/abduction', { cwd: root }).toString().trim() !== ''
    return `commit ${commit}${dirty ? ' with local changes' : ''}`
  } catch {
    return 'an unknown commit'
  }
}

const info = `${gitInfo()}, built ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`

const result = await build({
  entryPoints: [join(here, 'sim.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  write: false,
  minify: false,
  legalComments: 'none',
  define: { BUILD_INFO: JSON.stringify(info) }
})

// A </script> inside the bundle would end the inline script early.
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const template = readFileSync(join(here, 'template.html'), 'utf8')
writeFileSync(out, template.replace('/*__SCRIPT__*/', () => script))
console.log(`Wrote ${out} (${info})`)
