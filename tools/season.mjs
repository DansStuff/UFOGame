// Switches the scene to a seasonal promotion, or shows which season it is dressed for:
//   npm run season                 # which season, and whether every file agrees
//   npm run season -- christmas    # dress the scene for Christmas
//   npm run season -- normal       # back to the normal game
//
// Code reads SEASON from src/season.ts, so the snow, hats, cows, presents, bunker and lights follow it. This script
// writes SEASON there and also switches what code cannot: the Planet entity's model in assets/scene/main.composite
// (the runtime may load the composite before any code runs) and the season block of .dclignore, which keeps the
// models the season does not use out of the deploy. Rebuild and deploy afterwards.
// Seasonal entities placed in the Creator Hub (HUB_ENTITIES) are not touched: show or hide them there.
//
// To add a season: add it to `Season` in src/season.ts and a row to SEASONS below.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SEASON_FILE = join(root, 'src', 'season.ts')
const COMPOSITE_FILE = join(root, 'assets', 'scene', 'main.composite')
const DCLIGNORE_FILE = join(root, '.dclignore')

/** Models only Christmas uses. */
const CHRISTMAS_ONLY = [
  'assets/scene/Models/PlanetFestive.gltf',
  'assets/scene/Models/PlanetFestive.bin',
  'assets/scene/Models/Bunker/bunker_festive.glb',
  'assets/scene/Models/Cargo/present.glb',
  'assets/scene/Models/Cosmetics/santa_hat.glb',
  'assets/scene/Models/Abductable/cow_christmas.glb',
  'assets/images/snowflake.png'
]

/** Models the normal game uses that Christmas swaps out (planet, corn, bunker). */
const NORMAL_ONLY = [
  'assets/scene/Models/Planet.gltf',
  'assets/scene/Models/Planet.bin',
  'assets/scene/Models/PlanetProps/cornField.glb',
  'assets/scene/Models/PlanetProps/cornField_picked.glb',
  'assets/scene/Models/Cargo/corn_cob.glb',
  'assets/scene/Models/Bunker/bunker.glb'
]

/**
 * Seasonal entities authored in the Creator Hub, which this script leaves alone: switch them there. Their models
 * stay out of the season lists above, so they deploy whichever season it is.
 */
const HUB_ENTITIES = { christmas: ['ChristmasLights'] }

/** Per season: the planet model, and the files left out of the deploy. */
const SEASONS = {
  normal: { planet: 'assets/scene/Models/Planet.gltf', ignore: CHRISTMAS_ONLY },
  christmas: { planet: 'assets/scene/Models/PlanetFestive.gltf', ignore: NORMAL_ONLY }
}

const SEASON_LINE = /^export const SEASON: Season = '([a-z]+)'$/m
const BLOCK_BEGIN = '# season:begin'
const BLOCK_END = '# season:end'

function fail(message) {
  console.error(`season: ${message}`)
  process.exit(1)
}

function eol(text) {
  return text.includes('\r\n') ? '\r\n' : '\n'
}

function readSeason() {
  const match = readFileSync(SEASON_FILE, 'utf8').match(SEASON_LINE)
  if (!match) fail(`no "export const SEASON: Season = '...'" line in ${SEASON_FILE}`)
  return match[1]
}

function writeSeason(season) {
  const text = readFileSync(SEASON_FILE, 'utf8')
  const typeLine = text.match(/^export type Season = (.+)$/m)
  if (!typeLine || !typeLine[1].includes(`'${season}'`)) fail(`'${season}' is not in the Season type in src/season.ts`)
  writeFileSync(SEASON_FILE, text.replace(SEASON_LINE, `export const SEASON: Season = '${season}'`))
}

/** The Planet entity's GltfContainer in the composite, found through its Name. */
function planetModel(composite) {
  const component = (name) => composite.components.find((entry) => entry.name === name)
  const names = component('core-schema::Name')?.data ?? {}
  const id = Object.keys(names).find((key) => names[key].json.value === 'Planet')
  if (id === undefined) fail('no entity named Planet in main.composite')
  const gltf = component('core::GltfContainer')?.data?.[id]
  if (gltf === undefined) fail('the Planet entity has no GltfContainer in main.composite')
  return gltf.json
}

function readComposite() {
  const text = readFileSync(COMPOSITE_FILE, 'utf8')
  return { text, composite: JSON.parse(text) }
}

/** Rewrites only the planet's `src` string, so the rest of the file stays byte for byte as the Creator Hub wrote it. */
function writePlanet(src) {
  const { text, composite } = readComposite()
  const current = planetModel(composite).src
  if (current === src) return
  const from = `"src": ${JSON.stringify(current)}`
  if (text.split(from).length !== 2) fail(`expected ${from} exactly once in main.composite`)
  writeFileSync(COMPOSITE_FILE, text.replace(from, `"src": ${JSON.stringify(src)}`))
}

/** The lines between the season markers in .dclignore, or null when there is no block. */
function readIgnoreBlock() {
  const lines = readFileSync(DCLIGNORE_FILE, 'utf8').split(/\r?\n/)
  const begin = lines.indexOf(BLOCK_BEGIN)
  const end = lines.indexOf(BLOCK_END)
  if (begin === -1 || end < begin) return null
  return lines.slice(begin + 1, end).filter((line) => line !== '' && !line.startsWith('#'))
}

function writeIgnoreBlock(season, files) {
  const text = readFileSync(DCLIGNORE_FILE, 'utf8')
  const nl = eol(text)
  const block = [
    BLOCK_BEGIN,
    `# Written by \`npm run season\` (tools/season.mjs), do not edit: models ${season} does not use.`,
    ...files,
    BLOCK_END
  ].join(nl)
  const lines = text.split(/\r?\n/)
  const begin = lines.indexOf(BLOCK_BEGIN)
  const end = lines.indexOf(BLOCK_END)
  let out
  if (begin !== -1 && end > begin) {
    out = [...lines.slice(0, begin), block, ...lines.slice(end + 1)].join(nl)
  } else {
    out = text.replace(/(\r?\n)*$/, '') + nl + nl + block + nl
  }
  writeFileSync(DCLIGNORE_FILE, out)
}

/** What disagrees with `season`, one line each. */
function mismatches(season) {
  const want = SEASONS[season]
  const problems = []
  const planet = planetModel(readComposite().composite).src
  if (planet !== want.planet) problems.push(`main.composite loads ${planet}, ${season} wants ${want.planet}`)
  const ignored = readIgnoreBlock()
  if (ignored === null) problems.push('.dclignore has no season block')
  else if (ignored.join('\n') !== want.ignore.join('\n')) problems.push(`.dclignore's season block is not ${season}'s`)
  return problems
}

const requested = process.argv[2]
const current = readSeason()

if (requested === undefined) {
  if (!(current in SEASONS)) fail(`src/season.ts says '${current}', which has no row in tools/season.mjs`)
  const problems = mismatches(current)
  console.log(`Season: ${current}`)
  for (const problem of problems) console.log(`  out of step: ${problem}`)
  if (problems.length > 0) console.log(`  run "npm run season -- ${current}" to fix`)
  process.exit(problems.length > 0 ? 1 : 0)
}

if (!(requested in SEASONS)) fail(`unknown season '${requested}'; one of: ${Object.keys(SEASONS).join(', ')}`)
const season = SEASONS[requested]
for (const file of [season.planet, ...CHRISTMAS_ONLY, ...NORMAL_ONLY]) {
  if (!existsSync(join(root, file))) fail(`missing ${file}`)
}

writeSeason(requested)
writePlanet(season.planet)
writeIgnoreBlock(requested, season.ignore)
const problems = mismatches(requested)
if (problems.length > 0) fail(problems.join('; '))
console.log(`Season: ${current} -> ${requested}. Planet: ${season.planet}.`)
for (const [owner, names] of Object.entries(HUB_ENTITIES)) {
  const action = owner === requested ? 'Show' : 'Hide or delete'
  console.log(`  Creator Hub: ${action} ${names.join(', ')} yourself (${owner} only).`)
}
console.log('Rebuild and deploy to ship it.')
