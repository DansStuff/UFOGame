/**
 * Browser side of the cow rarity simulator. Bundled by build.mjs with the scene's own COW_TYPES and constants
 * (src/abduction/constants.ts) and roll math (src/abduction/rarity.ts), so what it charts is what the server rolls.
 * Only the values come from the page's fields.
 */
import {
  COW_GOLDEN_CHANCE,
  COW_GOLDEN_SAMPLES_MULTIPLIER,
  COW_LUCK_MAX,
  COW_LUCK_PER_EXTRA_PLAYER,
  COW_SAMPLE_SCALING,
  COW_TYPES,
  type CowSampleScaling
} from '../../src/abduction/constants'
import {
  cowChances,
  cowOneIn,
  cowProbeCount,
  cowProbeSamples,
  cowSpawns,
  crewLuck,
  goldenChance,
  pickCowIndex,
  type CowRarity
} from '../../src/abduction/rarity'

declare const BUILD_INFO: string

type Row = CowRarity & { id: string; name: string }

type Settings = {
  rolls: number
  players: number
  luckPerPlayer: number
  luckMax: number
  /** From the three above, through the project's `crewLuck`. */
  luck: number
  goldenChance: number
  goldenSamples: number
  scaling: CowSampleScaling
  minutesPerCow: number
}

type Result = { counts: number[]; golden: number[] }

const DEFAULT_ROLLS = 100
const DEFAULT_MINUTES_PER_COW = 1.5
/** Crew sizes compared in the crew table, besides the current one. */
const PLAYER_COLUMNS = [1, 2, 3, 4, 5, 6]
/** More rolls than this make the page sluggish to type into. */
const MAX_ROLLS = 5_000_000

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

const projectRows = (): Row[] =>
  COW_TYPES.map((cow) => ({ id: cow.id, name: cow.name, weight: cow.weight, placeholder: cow.placeholder === true }))

let rows: Row[] = projectRows()
let last: Result | null = null
let lastKey = ''

// MARK: Fields

const settingFields: Record<string, { value: () => string; min: number; max: number; integer?: boolean }> = {
  rolls: { value: () => String(DEFAULT_ROLLS), min: 1, max: MAX_ROLLS, integer: true },
  players: { value: () => '1', min: 0, max: 1000, integer: true },
  luckPerPlayer: { value: () => String(COW_LUCK_PER_EXTRA_PLAYER), min: 0, max: 1e6 },
  luckMax: { value: () => String(COW_LUCK_MAX), min: 1, max: 1e6 },
  goldenChance: { value: () => String(COW_GOLDEN_CHANCE), min: 0, max: 1 },
  goldenSamples: { value: () => String(COW_GOLDEN_SAMPLES_MULTIPLIER), min: 0, max: 1e6 },
  probesBase: { value: () => String(COW_SAMPLE_SCALING.probesBase), min: 0, max: 1e6 },
  probesExponent: { value: () => String(COW_SAMPLE_SCALING.probesExponent), min: -10, max: 10 },
  probesPerPlayer: { value: () => String(COW_SAMPLE_SCALING.probesPerPlayer), min: 0, max: 1e6 },
  perProbeBase: { value: () => String(COW_SAMPLE_SCALING.perProbeBase), min: 0, max: 1e6 },
  perProbeExponent: { value: () => String(COW_SAMPLE_SCALING.perProbeExponent), min: -10, max: 10 },
  minutesPerCow: { value: () => String(DEFAULT_MINUTES_PER_COW), min: 0, max: 1e6 }
}

/** The number in a field, or null (and the field marked invalid) when it is not one in range. */
function readNumber(input: HTMLInputElement, min: number, max: number, integer = false): number | null {
  const text = input.value.trim().replace(/,/g, '')
  const value = Number(text)
  const ok = text !== '' && Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value))
  input.setAttribute('aria-invalid', ok ? 'false' : 'true')
  return ok ? value : null
}

function readSettings(): Settings | null {
  const values: Record<string, number> = {}
  let ok = true
  for (const [id, spec] of Object.entries(settingFields)) {
    const value = readNumber($<HTMLInputElement>(id), spec.min, spec.max, spec.integer)
    if (value === null) ok = false
    else values[id] = value
  }
  for (let i = 0; i < rows.length; i++) {
    const input = document.querySelector<HTMLInputElement>(`input[data-weight="${i}"]`)
    if (input === null) continue
    const weight = readNumber(input, 0, 1e12)
    if (weight === null) ok = false
    else rows[i].weight = weight
  }
  if (!ok) return null
  return {
    rolls: values.rolls,
    players: values.players,
    luckPerPlayer: values.luckPerPlayer,
    luckMax: values.luckMax,
    luck: crewLuck(values.players, values.luckPerPlayer, values.luckMax),
    goldenChance: values.goldenChance,
    goldenSamples: values.goldenSamples,
    scaling: {
      probesBase: values.probesBase,
      probesExponent: values.probesExponent,
      probesPerPlayer: values.probesPerPlayer,
      perProbeBase: values.perProbeBase,
      perProbeExponent: values.perProbeExponent
    },
    minutesPerCow: values.minutesPerCow
  }
}

function resetFields(): void {
  rows = projectRows()
  for (const [id, spec] of Object.entries(settingFields)) $<HTMLInputElement>(id).value = spec.value()
  buildCowTable()
}

// MARK: Rolling

/** `rolls` cows through the project's own pick and golden roll. */
function roll(settings: Settings): Result {
  const counts = rows.map(() => 0)
  const golden = rows.map(() => 0)
  const goldChance = goldenChance(settings.goldenChance, settings.luck)
  if (!rows.some(cowSpawns)) return { counts, golden }
  for (let i = 0; i < settings.rolls; i++) {
    const index = pickCowIndex(rows, settings.luck)
    counts[index]++
    // rollGolden in models.ts, less the admin override.
    if (Math.random() < goldChance) golden[index]++
  }
  return { counts, golden }
}

/**
 * Expected draws until every chance in `chances` has come up at least once (unequal coupon collector):
 * the integral over t of 1 - product(1 - e^(-p t)), by Simpson's rule.
 */
function expectedToCollectAll(chances: number[]): number {
  const p = chances.filter((c) => c > 0)
  if (p.length === 0) return Infinity
  const end = 40 / Math.min(...p)
  const steps = 20000
  const h = end / steps
  const f = (t: number): number => {
    let all = 1
    for (const c of p) all *= 1 - Math.exp(-c * t)
    return 1 - all
  }
  let sum = f(0) + f(end)
  for (let i = 1; i < steps; i++) sum += f(i * h) * (i % 2 === 1 ? 4 : 2)
  return (sum * h) / 3
}

// MARK: Formatting

function formatInt(value: number): string {
  return Math.round(value).toLocaleString('en-US')
}

function formatNumber(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '-'
  return value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 })
}

function formatPercent(value: number): string {
  if (value <= 0) return '0%'
  if (value < 0.001) return `${(value * 100).toPrecision(2)}%`
  return `${(value * 100).toFixed(value < 0.01 ? 2 : 1)}%`
}

/** "1 in N" the way the Cows tab rounds it. */
function formatOneIn(oneIn: number): string {
  if (!Number.isFinite(oneIn)) return 'never'
  if (oneIn < 10) return `1 in ${formatNumber(oneIn, 1)}`
  return `1 in ${formatInt(oneIn)}`
}

function formatChanceAsOneIn(chance: number): string {
  return chance > 0 ? formatOneIn(1 / chance) : 'never'
}

function formatHours(cows: number, minutesPerCow: number): string {
  if (!Number.isFinite(cows)) return 'never'
  const hours = (cows * minutesPerCow) / 60
  return hours < 1 ? `${formatInt(hours * 60)} min` : `${formatNumber(hours, 1)} h`
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
}

// MARK: Cow table

function buildCowTable(): void {
  const table = $<HTMLTableElement>('cows')
  table.innerHTML = `
    <thead><tr>
      <th>Cow</th><th>Weight</th><th>Spawns</th><th>Card<br>(luck 1)</th><th>Chance<br>at luck</th>
      <th>Probes</th><th>Samples<br>per probe</th><th>Samples<br>per cow</th><th>Golden<br>per probe</th><th>Golden<br>per cow</th>
      <th>Rolled</th><th>Rolled %</th><th>Golden<br>rolled</th>
    </tr></thead>
    <tbody>${rows
      .map(
        (row, i) => `<tr data-row="${i}">
          <td>${escapeHtml(row.name)}</td>
          <td><input type="text" inputmode="decimal" data-weight="${i}" value="${row.weight}" aria-label="${escapeHtml(row.name)} weight"></td>
          <td><input type="checkbox" data-spawns="${i}" ${row.placeholder ? '' : 'checked'} aria-label="${escapeHtml(row.name)} spawns"></td>
          <td data-col="oneIn"></td><td data-col="chance"></td><td data-col="probes"></td><td data-col="perProbe"></td>
          <td data-col="samples"></td><td data-col="goldenPerProbe"></td><td data-col="goldenSamples"></td><td data-col="rolled"></td><td data-col="rolledPct"></td><td data-col="golden"></td>
        </tr>`
      )
      .join('')}</tbody>
    <tfoot><tr><td>Total</td><td data-col="weightTotal"></td><td></td><td></td><td></td><td></td><td></td>
      <td data-col="samplesAvg"></td><td></td><td></td><td data-col="rolledTotal"></td><td></td><td data-col="goldenTotal"></td></tr></tfoot>`
  for (const input of table.querySelectorAll<HTMLInputElement>('input[data-weight]')) {
    input.addEventListener('input', () => update())
  }
  for (const box of table.querySelectorAll<HTMLInputElement>('input[data-spawns]')) {
    box.addEventListener('change', () => {
      rows[Number(box.dataset.spawns)].placeholder = !box.checked
      update(true)
    })
  }
}

function cell(row: number, col: string): HTMLElement {
  return document.querySelector(`tr[data-row="${row}"] td[data-col="${col}"]`) as HTMLElement
}

function footCell(col: string): HTMLElement {
  return document.querySelector(`tfoot td[data-col="${col}"]`) as HTMLElement
}

// MARK: Chart

const SVG_NS = 'http://www.w3.org/2000/svg'

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag)
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value))
  return el
}

/** A bar from x to x + w with only its data end (right) rounded. */
function barPath(x: number, y: number, w: number, h: number, round: boolean): string {
  const r = round ? Math.min(4, w, h / 2) : 0
  return `M${x},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h} H${x} Z`
}

function niceStep(max: number, ticks: number): number {
  const raw = max / ticks
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * magnitude >= raw) return m * magnitude
  return 10 * magnitude
}

function compact(value: number): string {
  if (value >= 1e6) return `${formatNumber(value / 1e6, 1)}M`
  if (value >= 1e4) return `${formatNumber(value / 1e3, 0)}K`
  return formatInt(value)
}

function drawChart(settings: Settings, result: Result, chances: number[]): void {
  const host = $('chart')
  host.querySelector('svg')?.remove()
  const tooltip = $('tooltip')
  const shown = rows.map((_, i) => i)
  const width = 900
  const labelWidth = 130
  const valueRoom = 70
  const rowHeight = 34
  const barHeight = 20
  const top = 8
  const axisHeight = 24
  const plotWidth = width - labelWidth - valueRoom
  const height = top + shown.length * rowHeight + axisHeight
  const expected = chances.map((c) => c * settings.rolls)
  const maxValue = Math.max(1, ...result.counts, ...expected)
  const step = niceStep(maxValue, 5)
  const axisMax = Math.ceil(maxValue / step) * step
  const x = (v: number): number => labelWidth + (v / axisMax) * plotWidth

  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': 'Cows rolled per kind' })
  for (let v = 0; v <= axisMax + step / 2; v += step) {
    root.appendChild(svg('line', { x1: x(v), x2: x(v), y1: top, y2: height - axisHeight, stroke: 'var(--grid)', 'stroke-width': 1 }))
    const label = svg('text', { x: x(v), y: height - 6, 'text-anchor': 'middle', class: 'muted' })
    label.textContent = compact(v)
    root.appendChild(label)
  }

  shown.forEach((index, slot) => {
    const row = rows[index]
    const y = top + slot * rowHeight
    const barY = y + (rowHeight - barHeight) / 2
    const normal = result.counts[index] - result.golden[index]
    const golden = result.golden[index]
    const name = svg('text', { x: 0, y: y + rowHeight / 2 + 4, class: cowSpawns(row) ? '' : 'muted' })
    name.textContent = row.name
    root.appendChild(name)

    const normalW = x(normal) - labelWidth
    const goldenW = x(golden) - labelWidth
    const gap = normalW > 0 && goldenW > 0 ? 2 : 0
    if (normalW > 0) {
      root.appendChild(svg('path', { d: barPath(labelWidth, barY, normalW, barHeight, goldenW <= 0), fill: 'var(--series-normal)' }))
    }
    if (goldenW > 0) {
      root.appendChild(
        svg('path', { d: barPath(labelWidth + normalW + gap, barY, goldenW, barHeight, true), fill: 'var(--series-golden)' })
      )
    }
    const endX = labelWidth + normalW + gap + goldenW
    if (chances[index] > 0) {
      const ex = x(expected[index])
      root.appendChild(svg('line', { x1: ex, x2: ex, y1: barY - 4, y2: barY + barHeight + 4, stroke: 'var(--text-primary)', 'stroke-width': 2 }))
    }
    // The count sits at the bar's end, or past the expected tick when the tick would run through it.
    const valueText = formatInt(result.counts[index])
    const valueWidth = valueText.length * 7.5
    let valueX = endX + 6
    const tickX = chances[index] > 0 ? x(expected[index]) : -Infinity
    if (tickX >= valueX - 4 && tickX <= valueX + valueWidth + 4) valueX = tickX + 6
    const value = svg('text', { x: valueX, y: y + rowHeight / 2 + 4 })
    value.textContent = valueText
    root.appendChild(value)

    const hit = svg('rect', { x: 0, y, width, height: rowHeight, fill: 'transparent' })
    hit.addEventListener('mousemove', (event) => {
      const box = host.getBoundingClientRect()
      tooltip.innerHTML = `<b>${escapeHtml(row.name)}</b>
        <div class="row"><span>Rolled</span><span>${formatInt(result.counts[index])}</span></div>
        <div class="row"><span>Normal</span><span>${formatInt(normal)}</span></div>
        <div class="row"><span>Golden</span><span>${formatInt(golden)}</span></div>
        <div class="row"><span>Expected</span><span>${formatNumber(expected[index], 1)}</span></div>
        <div class="row"><span>Chance</span><span>${formatChanceAsOneIn(chances[index])}</span></div>`
      tooltip.style.display = 'block'
      const left = Math.min(event.clientX - box.left + 14, box.width - tooltip.offsetWidth - 4)
      tooltip.style.left = `${left}px`
      tooltip.style.top = `${event.clientY - box.top + 14}px`
    })
    hit.addEventListener('mouseleave', () => (tooltip.style.display = 'none'))
    root.appendChild(hit)
  })
  host.appendChild(root)
  $('chart-title').textContent = `Cows rolled: ${formatInt(settings.rolls)} rolls, ${playersText(settings.players)} (rarity x${formatNumber(settings.luck, 2)})`
}

function playersText(players: number): string {
  return `${formatInt(players)} ${players === 1 ? 'player' : 'players'}`
}

// MARK: Crew table

function drawLuckTable(settings: Settings): void {
  const crews = [...new Set([...PLAYER_COLUMNS, Math.max(1, settings.players)])].sort((a, b) => a - b)
  const lucks = crews.map((p) => crewLuck(p, settings.luckPerPlayer, settings.luckMax))
  const head = crews
    .map((p, i) => {
      const current = p === Math.max(1, settings.players)
      return `<th>${current ? '<u>' : ''}${playersText(p)}<br>x${formatNumber(lucks[i], 2)}${current ? '</u>' : ''}</th>`
    })
    .join('')
  const perLuck = lucks.map((l) => cowChances(rows, l))
  const body = rows
    .map((row, i) =>
      cowSpawns(row)
        ? `<tr><td>${escapeHtml(row.name)}</td>${perLuck.map((c) => `<td>${formatChanceAsOneIn(c[i])}</td>`).join('')}</tr>`
        : ''
    )
    .join('')
  const golden = `<tr><td>Golden</td>${lucks
    .map((l) => `<td>${formatPercent(goldenChance(settings.goldenChance, l))}</td>`)
    .join('')}</tr>`
  $<HTMLTableElement>('luck-table').innerHTML = `<thead><tr><th>Chance</th>${head}</tr></thead><tbody>${body}${golden}</tbody>`
}

// MARK: Tiles

function tile(label: string, value: string, note: string): string {
  return `<div class="tile"><div class="label">${label}</div><div class="value">${value}</div><div class="note">${note}</div></div>`
}

/** Expected samples per cow for each player, golden cows' share included. */
function expectedSamplesPerCow(chances: number[], samplesPerCow: number[], goldenPerCow: number[], goldChance: number): number {
  return chances.reduce((sum, c, i) => sum + c * ((1 - goldChance) * samplesPerCow[i] + goldChance * goldenPerCow[i]), 0)
}

function drawTiles(
  settings: Settings,
  result: Result,
  chances: number[],
  samplesPerCow: number[],
  goldenPerCow: number[]
): void {
  const rolledSamples = result.counts.reduce(
    (sum, n, i) => sum + (n - result.golden[i]) * samplesPerCow[i] + result.golden[i] * goldenPerCow[i],
    0
  )
  const goldenRolled = result.golden.reduce((a, b) => a + b, 0)
  const goldChance = goldenChance(settings.goldenChance, settings.luck)
  const expectedPerCow = expectedSamplesPerCow(chances, samplesPerCow, goldenPerCow, goldChance)
  const allKinds = expectedToCollectAll(chances)
  const allGolden = expectedToCollectAll(chances.map((c) => c * goldChance))
  const rarest = chances.reduce((best, c, i) => (c > 0 && (best < 0 || c < chances[best]) ? i : best), -1)
  $('tiles').innerHTML = [
    tile('Samples from these rolls', formatInt(rolledSamples), `each player, ${formatNumber(rolledSamples / Math.max(1, settings.rolls), 2)} per cow`),
    tile('Rarity multiplier', `x${formatNumber(settings.luck, 2)}`, `${playersText(settings.players)}, max x${formatNumber(settings.luckMax, 2)}`),
    tile('Expected samples per cow', formatNumber(expectedPerCow, 2), `each player, ${playersText(settings.players)}, golden included`),
    tile('Golden cows rolled', formatInt(goldenRolled), `chance ${formatPercent(goldChance)} per cow`),
    tile(
      'Cows to find the rarest',
      rarest < 0 ? '-' : formatNumber(1 / chances[rarest], 1),
      rarest < 0 ? 'no cow spawns' : `${escapeHtml(rows[rarest].name)}, about ${formatHours(1 / chances[rarest], settings.minutesPerCow)}`
    ),
    tile('Cows to find all kinds', formatNumber(allKinds, 0), `about ${formatHours(allKinds, settings.minutesPerCow)}`),
    tile('Cows to find every kind golden', formatNumber(allGolden, 0), `about ${formatHours(allGolden, settings.minutesPerCow)}`)
  ].join('')
}

// MARK: Update

/** Reads every field and redraws. Rolls again only when a field that changes the rolls did, or `reroll`. */
function update(reroll = false): void {
  const settings = readSettings()
  const status = $('status')
  if (settings === null) {
    status.textContent = 'Fix the fields marked in red.'
    return
  }
  status.textContent = rows.some(cowSpawns) ? '' : 'No row spawns: turn on Spawns and give it a weight above 0.'
  $('luck').textContent = `x${formatNumber(settings.luck, 2)}`
  const key = JSON.stringify([rows, settings.rolls, settings.luck, settings.goldenChance])
  if (reroll || last === null || key !== lastKey) {
    last = roll(settings)
    lastKey = key
  }
  const result = last
  const chances = cowChances(rows, settings.luck)
  const probes = rows.map((_, i) => cowProbeCount(rows, i, settings.scaling, settings.players))
  const perProbe = rows.map((_, i) => cowProbeSamples(rows, i, settings.scaling, false, settings.goldenSamples))
  const goldenPerProbe = rows.map((_, i) => cowProbeSamples(rows, i, settings.scaling, true, settings.goldenSamples))
  const samplesPerCow = probes.map((p, i) => p * perProbe[i])
  const goldenPerCow = probes.map((p, i) => p * goldenPerProbe[i])
  const goldChance = goldenChance(settings.goldenChance, settings.luck)

  rows.forEach((row, i) => {
    const tr = document.querySelector(`tr[data-row="${i}"]`) as HTMLElement
    tr.classList.toggle('off', !cowSpawns(row))
    cell(i, 'oneIn').textContent = formatOneIn(cowOneIn(rows, i))
    cell(i, 'chance').textContent = cowSpawns(row) ? formatChanceAsOneIn(chances[i]) : 'never'
    cell(i, 'probes').textContent = formatInt(probes[i])
    cell(i, 'perProbe').textContent = formatInt(perProbe[i])
    cell(i, 'samples').textContent = formatInt(samplesPerCow[i])
    cell(i, 'goldenPerProbe').textContent = formatInt(goldenPerProbe[i])
    cell(i, 'goldenSamples').textContent = formatInt(goldenPerCow[i])
    cell(i, 'rolled').textContent = formatInt(result.counts[i])
    cell(i, 'rolledPct').textContent = formatPercent(result.counts[i] / Math.max(1, settings.rolls))
    cell(i, 'golden').textContent = formatInt(result.golden[i])
  })
  footCell('weightTotal').textContent = formatNumber(
    rows.reduce((sum, r) => sum + (cowSpawns(r) ? r.weight : 0), 0),
    3
  )
  footCell('samplesAvg').textContent = `avg ${formatNumber(expectedSamplesPerCow(chances, samplesPerCow, goldenPerCow, goldChance), 1)}`
  footCell('rolledTotal').textContent = formatInt(result.counts.reduce((a, b) => a + b, 0))
  footCell('goldenTotal').textContent = formatInt(result.golden.reduce((a, b) => a + b, 0))

  drawChart(settings, result, chances)
  drawLuckTable(settings)
  drawTiles(settings, result, chances, samplesPerCow, goldenPerCow)
}

// MARK: Copy

function copyAsTypeScript(): void {
  const settings = readSettings()
  if (settings === null) return
  const lines = [
    '// src/abduction/constants.ts',
    '// COW_TYPES weights:',
    ...rows.map((row) => `//   ${row.id}: weight: ${row.weight},${row.placeholder ? ' (placeholder)' : ''}`),
    'export const COW_SAMPLE_SCALING: CowSampleScaling = {',
    `  probesBase: ${settings.scaling.probesBase},`,
    `  probesExponent: ${settings.scaling.probesExponent},`,
    `  probesPerPlayer: ${settings.scaling.probesPerPlayer},`,
    `  perProbeBase: ${settings.scaling.perProbeBase},`,
    `  perProbeExponent: ${settings.scaling.perProbeExponent}`,
    '}',
    `export const COW_LUCK_PER_EXTRA_PLAYER = ${settings.luckPerPlayer}`,
    `export const COW_LUCK_MAX = ${settings.luckMax}`,
    `export const COW_GOLDEN_CHANCE = ${settings.goldenChance}`,
    `export const COW_GOLDEN_SAMPLES_MULTIPLIER = ${settings.goldenSamples}`
  ]
  const text = lines.join('\n')
  navigator.clipboard.writeText(text).then(
    () => ($('status').textContent = 'Copied. Paste the weights into their COW_TYPES rows.'),
    () => {
      $('status').textContent = 'Clipboard blocked; the values are in the console.'
      console.log(text)
    }
  )
}

// MARK: Start

$('build-info').textContent = `Rolls with the scene's own code: COW_TYPES, constants and rarity.ts as of ${BUILD_INFO}. Edit any field to try other values; nothing here changes the project.`
resetFields()
for (const id of Object.keys(settingFields)) $(id).addEventListener('input', () => update())
$('roll').addEventListener('click', () => update(true))
$('reset').addEventListener('click', () => {
  resetFields()
  update(true)
})
$('copy').addEventListener('click', copyAsTypeScript)
for (const input of document.querySelectorAll<HTMLInputElement>('input[type="text"]')) {
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') update(true)
  })
}
update(true)
