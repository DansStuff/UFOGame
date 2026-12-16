// Switches the scene to a seasonal promotion, or shows which season it is dressed for:
//   npm run season                 # which season, and whether .dclignore agrees
//   npm run season -- christmas    # dress the scene for Christmas
//   npm run season -- normal       # back to the normal game
//
// Code reads SEASON from src/season.ts, so the snow, hats, cows, presents and bunker follow it. This script writes
// SEASON there and the season block of .dclignore, which keeps the models the season's code does not use out of the
// deploy. It never touches main.composite: what is placed in the Creator Hub (the planet's model, the ship's
// Christmas lights) is switched there by hand, and the script prints those steps (HUB_STEPS) as a reminder.
// Rebuild and deploy afterwards.
//
// To add a season: add it to `Season` in src/season.ts and a row to SEASONS and HUB_STEPS below.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SEASON_FILE = join(root, 'src', 'season.ts')
const DCLIGNORE_FILE = join(root, '.dclignore')

/**
 * Models only Christmas code loads. Models the Creator Hub places (PlanetFestive.gltf, ChristmasLights.glb) are not
 * listed in either list, so they deploy whichever season it is and the Hub can always find them.
 */
const CHRISTMAS_ONLY = [
  'assets/scene/Models/Bunker/bunker_festive.glb',
  'assets/scene/Models/Cargo/present.glb',
  'assets/scene/Models/Cosmetics/santa_hat.glb',
  'assets/scene/Models/Abductable/cow_christmas.glb',
  'assets/images/snowflake.png'
]

/** Models only the normal game's code loads, which Christmas swaps out (corn, bunker). */
const NORMAL_ONLY = [
  'assets/scene/Models/PlanetProps/cornField.glb',
  'assets/scene/Models/PlanetProps/cornField_picked.glb',
  'assets/scene/Models/Cargo/corn_cob.glb',
  'assets/scene/Models/Bunker/bunker.glb'
]

/** Per season: the files left out of the deploy. */
const SEASONS = {
  normal: { ignore: CHRISTMAS_ONLY },
  christmas: { ignore: NORMAL_ONLY }
}

/** Per season: what to switch by hand in the Creator Hub (main.composite). */
const HUB_STEPS = {
  normal: [
    'Planet: set its GltfContainer to assets/scene/Models/Planet.gltf',
    'ChristmasLights: hide or delete it'
  ],
  christmas: [
    'Planet: set its GltfContainer to assets/scene/Models/PlanetFestive.gltf',
    'ChristmasLights: show it (a child of Ship at identity, ChristmasLights.glb, no colliders)'
  ]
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
  const problems = []
  const ignored = readIgnoreBlock()
  if (ignored === null) problems.push('.dclignore has no season block')
  else if (ignored.join('\n') !== SEASONS[season].ignore.join('\n')) {
    problems.push(`.dclignore's season block is not ${season}'s`)
  }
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
for (const file of [...CHRISTMAS_ONLY, ...NORMAL_ONLY]) {
  if (!existsSync(join(root, file))) fail(`missing ${file}`)
}

writeSeason(requested)
writeIgnoreBlock(requested, SEASONS[requested].ignore)
const problems = mismatches(requested)
if (problems.length > 0) fail(problems.join('; '))
console.log(`Season: ${current} -> ${requested}.`)
console.log('Now switch these in the Creator Hub by hand:')
for (const step of HUB_STEPS[requested] ?? []) console.log(`  - ${step}`)
console.log('Then rebuild and deploy to ship it.')
