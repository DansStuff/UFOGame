import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import {
  Background,
  Column,
  Icon,
  Layer,
  ProgressBar,
  Row,
  Tabs,
  Text,
  ZoneType,
  atlasIconsFontAwesome
} from '@stom66/dcl-ui-component-kit'
import { COW_TYPES, cowInSeason, type CowType } from '../../abduction/constants'
import { cowTypeOneIn } from '../../abduction/models'
import {
  getLocalPlayerCows,
  getLocalPlayerDailyBonus,
  getLocalPlayerSamples,
  getLocalPlayerStats,
  sampleTierProgress,
  type LocalDailyBonus
} from '../../samples'
import { DAILY_BONUS_FIRST, DAILY_BONUS_MAX, DAILY_BONUS_STEP, SAMPLE_REWARD_TIERS } from '../../samples/constants'
import type { CowTally } from '../../samples/state'
import { dailyBonusAmount } from '../../samples/daily'
import { IS_CHRISTMAS } from '../../season'
import { playSfx } from '../../sfx'
import {
  COWS_CARD_GAP,
  COWS_CARD_PADDING,
  COWS_CARD_WIDTH,
  COWS_NAME_FONT_SIZE,
  COWS_PER_ROW,
  COWS_PORTRAIT_BACKING,
  COWS_PORTRAIT_SIZE,
  COWS_SILHOUETTE_COLOR,
  REDEEM_CARD_GAP,
  REDEEM_CARD_HEIGHT,
  REDEEM_CARD_ICON_SIZE,
  REDEEM_CARD_RADIUS,
  REDEEM_CARD_WIDTH_PERCENT,
  POPUP_COLOR_ACCENT,
  POPUP_COLOR_CARD,
  POPUP_COLOR_CARD_LOCKED,
  POPUP_COLOR_EDGE,
  POPUP_COLOR_GOLD,
  POPUP_COLOR_MUTED,
  POPUP_COLOR_PANEL,
  POPUP_COLOR_SAMPLE,
  POPUP_COLOR_TEXT,
  POPUP_COLOR_WELL,
  POPUP_COLOR_ON_ACCENT,
  REDEEM_DAILY_CHIP_GAP,
  REDEEM_DAILY_CHIP_HEIGHT,
  REDEEM_DAILY_CHIP_WIDTH,
  REDEEM_DAILY_LINE_GAP,
  REDEEM_DAILY_MIN_HEIGHT,
  REDEEM_DAILY_PADDING,
  REDEEM_DAILY_PADDING_Y,
  REDEEM_DAILY_SECTION_GAP,
  REDEEM_DAILY_TIMER_FONT_SIZE,
  REDEEM_DAILY_TITLE_FONT_SIZE,
  REDEEM_DAILY_WIDTH_PERCENT,
  REDEEM_MARKER_IMAGE,
  REDEEM_MARKER_SIZE,
  REDEEM_PILL_HEIGHT,
  REDEEM_SMALL_FONT_SIZE,
  REDEEM_SUMMARY_FONT_SIZE,
  REDEEM_TAB_FONT_SIZE,
  REDEEM_TAB_HEIGHT,
  REDEEM_TEXT_FONT_SIZE,
  REDEEM_TIER_PIP_SIZE,
  REDEEM_TRACK_HEIGHT,
  REDEEM_TRACK_INSET_PERCENT,
  REDEEM_WINDOW_HEIGHT,
  REDEEM_WINDOW_WIDTH,
  STATS_CARD_GAP,
  STATS_CARD_HEIGHT,
  STATS_CARD_PADDING_X,
  STATS_CARD_WIDTH
} from '../constants'
import { popupBackdropLayer } from './popupBackdrop.layer'
import { CenteredText, CloseButton } from './popupParts'

// MARK: Track math
// The track runs left to right across the tab. Tiers sit at even steps along it
// (like a battle pass), not at distances proportional to their thresholds, and the
// marker moves in a straight line between the tiers on either side of the total.

/** Where tier `index` sits along the track, 0 to 1. */
function tierFraction(index: number): number {
  return (index + 1) / (SAMPLE_REWARD_TIERS.length + 1)
}

/** Where the marker sits along the track for this many samples, 0 to 1. Stops at the last tier. */
function markerFraction(samples: number): number {
  let fromSamples = 0
  let fromFraction = 0
  for (let index = 0; index < SAMPLE_REWARD_TIERS.length; index++) {
    const threshold = SAMPLE_REWARD_TIERS[index]
    const toFraction = tierFraction(index)
    if (samples < threshold) {
      const t = (samples - fromSamples) / (threshold - fromSamples)
      return fromFraction + (toFraction - fromFraction) * Math.max(0, t)
    }
    fromSamples = threshold
    fromFraction = toFraction
  }
  return fromFraction
}

/** Percent from the left of the track area, with the track inset from both edges. */
function trackPercent(fraction: number): number {
  return REDEEM_TRACK_INSET_PERCENT + fraction * (100 - 2 * REDEEM_TRACK_INSET_PERCENT)
}

/** Line under the track: what the next unlock needs. */
function nextUnlockText(samples: number): string {
  const { tiersReached, next } = sampleTierProgress(samples)
  if (next === null) return `All ${SAMPLE_REWARD_TIERS.length} rewards unlocked`
  const left = next - samples
  return `${left} more ${left === 1 ? 'sample' : 'samples'} to unlock reward ${tiersReached + 1}`
}

// MARK: Pieces

/** A short label on a fully rounded well, like "1 in 8" or "10 samples". */
function Pill(props: { key?: string; id: string; value: string; fontColor: Color4 }) {
  return (
    <UiEntity
      key={props.id}
      uiTransform={{
        height: REDEEM_PILL_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'center',
        padding: { left: 12, right: 12 },
        borderRadius: REDEEM_PILL_HEIGHT / 2,
        flexShrink: 0
      }}
      uiBackground={{ color: POPUP_COLOR_WELL }}
    >
      <CenteredText key={`${props.id}_text`} value={props.value} fontSize={REDEEM_SMALL_FONT_SIZE} fontColor={props.fontColor} />
    </UiEntity>
  )
}

/** A headline row: a big number, then what it counts. */
function Summary(props: { key?: string; id: string; count: string; label: string; countColor: Color4 }) {
  return (
    <Row
      key={props.id}
      width="100%"
      height="auto"
      spacing={10}
      justifyContent="center"
      alignItems="center"
      uiTransform={{ flexShrink: 0 }}
    >
      <Text
        key={`${props.id}_count`}
        value={props.count}
        fontSize={REDEEM_SUMMARY_FONT_SIZE + 6}
        fontColor={props.countColor}
        textWrap="nowrap"
        uiTransform={{ width: 'auto', alignSelf: 'center' }}
      />
      <Text
        key={`${props.id}_label`}
        value={props.label}
        fontSize={REDEEM_SUMMARY_FONT_SIZE}
        fontColor={POPUP_COLOR_TEXT}
        textWrap="nowrap"
        uiTransform={{ width: 'auto', alignSelf: 'center' }}
      />
    </Row>
  )
}

/** One reward card above its tier on the track. Placeholder art: a lock, or a gift once unlocked. */
function RewardCard(props: { key?: string; index: number; unlocked: boolean }) {
  const threshold = SAMPLE_REWARD_TIERS[props.index]
  const left = trackPercent(tierFraction(props.index))
  const id = `reward_card_${props.index}`
  const well = REDEEM_CARD_ICON_SIZE + 32
  return (
    <Column
      key={id}
      width={`${REDEEM_CARD_WIDTH_PERCENT}%`}
      height={REDEEM_CARD_HEIGHT}
      spacing={12}
      justifyContent="center"
      alignItems="center"
      uiTransform={{
        positionType: 'absolute',
        position: { left: `${left - REDEEM_CARD_WIDTH_PERCENT / 2}%`, top: 0 }
      }}
    >
      <Background
        key={`${id}_chrome`}
        backgroundColor={props.unlocked ? POPUP_COLOR_CARD : POPUP_COLOR_CARD_LOCKED}
        borderColor={props.unlocked ? POPUP_COLOR_ACCENT : POPUP_COLOR_EDGE}
        borderRadius={REDEEM_CARD_RADIUS}
        borderWidth={2}
      />
      <CenteredText
        key={`${id}_title`}
        value={`Reward ${props.index + 1}`}
        fontSize={REDEEM_TEXT_FONT_SIZE}
        fontColor={props.unlocked ? POPUP_COLOR_TEXT : POPUP_COLOR_MUTED}
      />
      <UiEntity
        key={`${id}_well`}
        uiTransform={{
          width: well,
          height: well,
          borderRadius: well / 2,
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}
        uiBackground={{ color: POPUP_COLOR_WELL }}
      >
        <Icon
          key={`${id}_icon`}
          src={atlasIconsFontAwesome.source}
          uvs={props.unlocked ? atlasIconsFontAwesome.uv.gift : atlasIconsFontAwesome.uv.lock}
          width={REDEEM_CARD_ICON_SIZE}
          height={REDEEM_CARD_ICON_SIZE}
          iconColor={props.unlocked ? POPUP_COLOR_ACCENT : POPUP_COLOR_EDGE}
        />
      </UiEntity>
      <Pill
        id={`${id}_need`}
        value={`${threshold} samples`}
        fontColor={props.unlocked ? POPUP_COLOR_ACCENT : POPUP_COLOR_MUTED}
      />
    </Column>
  )
}

/** A circle on the track at a tier, filled once it is reached. */
function TierPip(props: { key?: string; index: number; reached: boolean }) {
  return (
    <UiEntity
      key={`tier_pip_${props.index}`}
      uiTransform={{
        positionType: 'absolute',
        position: { left: `${trackPercent(tierFraction(props.index))}%`, top: '50%' },
        width: REDEEM_TIER_PIP_SIZE,
        height: REDEEM_TIER_PIP_SIZE,
        margin: { left: -REDEEM_TIER_PIP_SIZE / 2, top: -REDEEM_TIER_PIP_SIZE / 2 },
        borderWidth: 3,
        borderColor: props.reached ? POPUP_COLOR_SAMPLE : POPUP_COLOR_EDGE,
        borderRadius: REDEEM_TIER_PIP_SIZE / 2
      }}
      uiBackground={{ color: props.reached ? POPUP_COLOR_SAMPLE : POPUP_COLOR_WELL }}
    />
  )
}

// MARK: Daily bonus

/** Streak days with a chip of their own: day 1 at DAILY_BONUS_FIRST up to the first day at DAILY_BONUS_MAX. */
const DAILY_CHIP_DAYS = Math.max(1, Math.ceil((DAILY_BONUS_MAX - DAILY_BONUS_FIRST) / DAILY_BONUS_STEP) + 1)

/** "05:12:09". */
function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const pad = (n: number) => `${n}`.padStart(2, '0')
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`
}

/** Left-aligned text sized to its words. */
function DailyText(props: { key?: string; id: string; value: string; fontSize: number; fontColor: Color4 }) {
  return (
    <Text
      key={props.id}
      value={props.value}
      fontSize={props.fontSize}
      fontColor={props.fontColor}
      textAlign="middle-left"
      textWrap="nowrap"
      uiTransform={{ width: 'auto' }}
    />
  )
}

/**
 * One streak day's chip: gold once claimed in the current streak, gold-edged for today's unclaimed bonus, dim for
 * days still ahead. The last chip stands for every day from there on.
 */
function DailyChip(props: { key?: string; day: number; state: 'claimed' | 'today' | 'ahead' }) {
  const id = `daily_chip_${props.day}`
  const claimed = props.state === 'claimed'
  return (
    <UiEntity
      key={id}
      uiTransform={{
        width: REDEEM_DAILY_CHIP_WIDTH,
        height: REDEEM_DAILY_CHIP_HEIGHT,
        borderRadius: REDEEM_DAILY_CHIP_HEIGHT / 2,
        borderWidth: props.state === 'today' ? 2 : 0,
        borderColor: POPUP_COLOR_GOLD,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      }}
      uiBackground={{ color: claimed ? POPUP_COLOR_GOLD : POPUP_COLOR_WELL }}
    >
      <CenteredText
        key={`${id}_text`}
        value={`+${dailyBonusAmount(props.day)}`}
        fontSize={REDEEM_SMALL_FONT_SIZE + 2}
        fontColor={claimed ? POPUP_COLOR_ON_ACCENT : props.state === 'today' ? POPUP_COLOR_GOLD : POPUP_COLOR_MUTED}
      />
    </UiEntity>
  )
}

function dailyChipState(day: number, daily: LocalDailyBonus): 'claimed' | 'today' | 'ahead' {
  // Past the last chip, the last chip stands for today.
  const today = Math.min(daily.streakDay, DAILY_CHIP_DAYS)
  if (day < today) return 'claimed'
  if (day > today) return 'ahead'
  return daily.claimedToday ? 'claimed' : 'today'
}

/**
 * The daily bonus card: whether today's bonus is still waiting for this player's first probe or already claimed,
 * the streak as chips, and the countdown to 00:00 UTC, when it resets. Times come from this client's clock.
 */
function DailyBonusCard() {
  const daily = getLocalPlayerDailyBonus()
  const ready = daily !== null && !daily.claimedToday
  const title = daily === null ? 'Daily bonus' : ready ? 'Daily bonus ready!' : 'Daily bonus claimed'
  const status =
    daily === null
      ? 'Loading...'
      : ready
        ? `+${daily.bonus} samples on your first probe today`
        : `+${daily.bonus} today. Tomorrow: +${daily.tomorrowBonus}`
  const streak = daily === null ? '' : `Day ${daily.streakDay} streak${ready ? '' : ', come back tomorrow'}`
  return (
    <UiEntity
      key="daily_card"
      uiTransform={{
        width: `${REDEEM_DAILY_WIDTH_PERCENT}%`,
        height: 'auto',
        minHeight: REDEEM_DAILY_MIN_HEIGHT,
        margin: { top: REDEEM_CARD_GAP },
        padding: {
          left: REDEEM_DAILY_PADDING,
          right: REDEEM_DAILY_PADDING,
          top: REDEEM_DAILY_PADDING_Y,
          bottom: REDEEM_DAILY_PADDING_Y
        },
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderRadius: REDEEM_CARD_RADIUS,
        borderWidth: 2,
        borderColor: ready ? POPUP_COLOR_GOLD : POPUP_COLOR_EDGE,
        flexShrink: 0
      }}
      uiBackground={{ color: POPUP_COLOR_CARD }}
    >
      <Column
        key="daily_status"
        width="auto"
        height="auto"
        spacing={REDEEM_DAILY_LINE_GAP}
        alignItems="flex-start"
        uiTransform={{ flexShrink: 0, margin: { right: REDEEM_DAILY_SECTION_GAP } }}
      >
        <DailyText
          id="daily_title"
          value={title}
          fontSize={REDEEM_DAILY_TITLE_FONT_SIZE}
          fontColor={ready ? POPUP_COLOR_GOLD : POPUP_COLOR_TEXT}
        />
        <DailyText id="daily_line" value={status} fontSize={REDEEM_TEXT_FONT_SIZE} fontColor={POPUP_COLOR_TEXT} />
        {streak !== '' ? (
          <DailyText id="daily_streak" value={streak} fontSize={REDEEM_SMALL_FONT_SIZE} fontColor={POPUP_COLOR_MUTED} />
        ) : null}
      </Column>
      {daily !== null ? (
        <Row
          key="daily_chips"
          width="auto"
          height="auto"
          spacing={REDEEM_DAILY_CHIP_GAP}
          alignItems="center"
          uiTransform={{ flexShrink: 0, margin: { right: REDEEM_DAILY_SECTION_GAP } }}
        >
          {Array.from({ length: DAILY_CHIP_DAYS }, (_, i) => (
            <DailyChip key={`daily_chip_${i + 1}`} day={i + 1} state={dailyChipState(i + 1, daily)} />
          ))}
        </Row>
      ) : null}
      <Column
        key="daily_timer"
        width="auto"
        height="auto"
        spacing={REDEEM_DAILY_LINE_GAP}
        alignItems="flex-end"
        uiTransform={{ flexShrink: 0 }}
      >
        <Text
          key="daily_timer_label"
          value="Resets in"
          fontSize={REDEEM_SMALL_FONT_SIZE}
          fontColor={POPUP_COLOR_MUTED}
          textAlign="middle-right"
          textWrap="nowrap"
          uiTransform={{ width: 'auto' }}
        />
        <Text
          key="daily_timer_value"
          value={daily === null ? '--:--:--' : formatCountdown(daily.msUntilReset)}
          fontSize={REDEEM_DAILY_TIMER_FONT_SIZE}
          fontColor={POPUP_COLOR_TEXT}
          textAlign="middle-right"
          textWrap="nowrap"
          uiTransform={{ width: 'auto' }}
        />
      </Column>
    </UiEntity>
  )
}

// MARK: Cows tab

/** The kinds on the Cows tab: those in play this season (`cowInSeason`). */
const COWS_TAB_COWS = COW_TYPES.filter(cowInSeason)

/**
 * The kinds on the Seasonal tab, all year: every holiday kind, also on the Cows tab while in season. The tab is left
 * out while there are none.
 */
const SEASONAL_COWS = COW_TYPES.filter((cow) => cow.season !== undefined)

/** `cows`, commonest first. */
function cowsByRarity(cows: CowType[]): CowType[] {
  return [...cows].sort((a, b) => b.weight - a.weight)
}

/** A row's rarity on its card, like "1 in 8" (`cowTypeOneIn`, at luck 1). */
function oneInText(cow: CowType): string {
  return `1 in ${Math.round(cowTypeOneIn(COW_TYPES.indexOf(cow)))}`
}

/**
 * One kind of cow: its portrait (golden once found golden, a silhouette until found), its name ("???" until
 * found) and how rare it is; on the Seasonal tab also how many this player has abducted (`abducted`).
 */
function CowCard(props: { key?: string; cow: CowType; found: boolean; golden: boolean; abducted?: number }) {
  const { cow, found, golden, abducted } = props
  const id = `cow_card_${cow.id}`
  const trim = golden ? POPUP_COLOR_GOLD : found ? POPUP_COLOR_ACCENT : POPUP_COLOR_EDGE
  return (
    <Column
      key={id}
      width={COWS_CARD_WIDTH}
      height="auto"
      spacing={8}
      padding={COWS_CARD_PADDING}
      alignItems="center"
      uiTransform={{ margin: COWS_CARD_GAP / 2 }}
    >
      <Background
        key={`${id}_chrome`}
        backgroundColor={found ? POPUP_COLOR_CARD : POPUP_COLOR_CARD_LOCKED}
        borderColor={trim}
        borderRadius={REDEEM_CARD_RADIUS}
        borderWidth={2}
      />
      <UiEntity
        key={`${id}_well`}
        uiTransform={{
          width: '100%',
          height: COWS_PORTRAIT_SIZE,
          borderRadius: REDEEM_CARD_RADIUS - 4,
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}
        uiBackground={{ color: COWS_PORTRAIT_BACKING }}
      >
        <UiEntity
          key={`${id}_portrait`}
          uiTransform={{ width: COWS_PORTRAIT_SIZE, height: COWS_PORTRAIT_SIZE }}
          uiBackground={{
            textureMode: 'stretch',
            texture: { src: golden ? cow.portraitGolden : cow.portrait },
            color: found ? Color4.White() : COWS_SILHOUETTE_COLOR
          }}
        />
      </UiEntity>
      <CenteredText
        key={`${id}_name`}
        value={found ? cow.name : '???'}
        fontSize={COWS_NAME_FONT_SIZE}
        fontColor={golden ? POPUP_COLOR_GOLD : found ? POPUP_COLOR_TEXT : POPUP_COLOR_MUTED}
      />
      <Pill
        id={`${id}_rarity`}
        value={golden ? `${oneInText(cow)} · Golden` : oneInText(cow)}
        fontColor={golden ? POPUP_COLOR_GOLD : found ? POPUP_COLOR_ACCENT : POPUP_COLOR_MUTED}
      />
      {abducted !== undefined ? (
        <Pill
          id={`${id}_abducted`}
          value={`${abducted} abducted`}
          fontColor={found ? POPUP_COLOR_TEXT : POPUP_COLOR_MUTED}
        />
      ) : null}
    </Column>
  )
}

/** `kinds` as cards in rows of COWS_PER_ROW, commonest first. */
function cowRows(kinds: CowType[]): CowType[][] {
  const cows = cowsByRarity(kinds)
  const rows: CowType[][] = []
  for (let i = 0; i < cows.length; i += COWS_PER_ROW) rows.push(cows.slice(i, i + COWS_PER_ROW))
  return rows
}

// MARK: Stats tab

/** One lifetime count on its own card: what it counts at the left, the number at the right. */
function StatCard(props: { key?: string; id: string; label: string; value: number }) {
  const id = `stat_card_${props.id}`
  return (
    <Row
      key={id}
      width={STATS_CARD_WIDTH}
      height={STATS_CARD_HEIGHT}
      spacing={0}
      justifyContent="space-between"
      alignItems="center"
      padding={{ left: STATS_CARD_PADDING_X, right: STATS_CARD_PADDING_X }}
      uiTransform={{ flexShrink: 0 }}
    >
      <Background
        key={`${id}_chrome`}
        backgroundColor={POPUP_COLOR_CARD}
        borderColor={POPUP_COLOR_EDGE}
        borderRadius={REDEEM_CARD_RADIUS}
        borderWidth={2}
      />
      <Text
        key={`${id}_label`}
        value={props.label}
        fontSize={REDEEM_SUMMARY_FONT_SIZE}
        fontColor={POPUP_COLOR_TEXT}
        textAlign="middle-left"
        // Kit Text defaults to width 100% and flexShrink 0, which pushes the number out past the card's end.
        uiTransform={{ width: 'auto', flexGrow: 1, flexShrink: 1, alignSelf: 'center' }}
      />
      <Text
        key={`${id}_value`}
        value={String(props.value)}
        fontSize={REDEEM_SUMMARY_FONT_SIZE + 6}
        fontColor={POPUP_COLOR_ACCENT}
        textAlign="middle-right"
        textWrap="nowrap"
        uiTransform={{ width: 'auto', flexShrink: 0, alignSelf: 'center' }}
      />
    </Row>
  )
}

// MARK: Tabs

type RedeemTab = 'rewards' | 'cows' | 'seasonal' | 'stats'

const TABS_ID = 'redeem_tabs'

/** Seasonal (holiday cows) only while COW_TYPES has a holiday kind. */
const TABS: Array<{ tab: RedeemTab; label: string }> = (
  [
    { tab: 'rewards', label: 'Rewards' },
    { tab: 'cows', label: 'Cows' },
    { tab: 'seasonal', label: 'Seasonal' },
    { tab: 'stats', label: 'Stats' }
  ] as Array<{ tab: RedeemTab; label: string }>
).filter((entry) => entry.tab !== 'seasonal' || SEASONAL_COWS.length > 0)

// MARK: RedeemLayer
/**
 * The cow window, opened from the top-right cow button: the kit's Tabs, REDEEM_WINDOW_WIDTH x
 * REDEEM_WINDOW_HEIGHT, centered over the dimmed popup backdrop (`popupBackdropLayer`; clicking it closes this),
 * with a round close button at the right end of the tab row. No frame or title of its own; the tabs name what is shown.
 * Rewards, laid out like a battle pass: a reward card per tier above a track, with the alien head marking this
 * player's progress along it (`samples/`), and the daily bonus card under it (`DailyBonusCard`: ready or claimed,
 * the streak, the countdown to 00:00 UTC); the cards are placeholders, and redeeming is not built yet. Cows: a
 * card per kind of cow in play this season (`cowInSeason`: a holiday kind only in its season) with its portrait, name
 * and rarity, golden once this player has found it golden, a silhouette until found (`getLocalPlayerCows`). Seasonal,
 * only while there is a holiday kind (`season`), all year: how many seasonal cows this player has abducted in all,
 * and the holiday kinds' cards again with how many of each. Stats: a card per lifetime count from this player's save
 * (`getLocalPlayerStats`): gifts eaten (at Christmas, or once some were eaten), corn eaten, tabloids read, cows
 * probed and times crashed.
 */
class RedeemLayer extends Layer {
  constructor() {
    super({
      id: 'redeem',
      zone: ZoneType.FullScreen,
      canBeHidden: true,
      startHidden: true,
      showFrom: 'bottom',
      hideTo: 'bottom',
      zIndex: 10
    })
  }

  /** True from the moment open() is called until close() is called. */
  get isOpen(): boolean {
    return !this.visibility.isHidden
  }

  open(): void {
    if (this.isOpen) return
    playSfx('uiWhooshIn')
    popupBackdropLayer.open('redeem', () => this.close())
    this.show()
  }

  close(): void {
    if (!this.isOpen) return
    playSfx('uiWhooshOut')
    popupBackdropLayer.close('redeem')
    this.hide()
  }

  protected body() {
    return (
      <UiEntity
        key="redeem_window"
        uiTransform={{
          width: REDEEM_WINDOW_WIDTH,
          height: REDEEM_WINDOW_HEIGHT,
          flexDirection: 'column',
          pointerFilter: 'block'
        }}
      >
        <Tabs
          key={TABS_ID}
          id={TABS_ID}
          defaultTab="rewards"
          backgroundColor={POPUP_COLOR_PANEL}
          uiTransform={{ flexGrow: 1 }}
          tabHeight={REDEEM_TAB_HEIGHT}
          fontSize={REDEEM_TAB_FONT_SIZE}
          onChange={() => playSfx('uiClick')}
          tabs={TABS.map((entry) => ({
            id: entry.tab,
            label: entry.label,
            content: () => this.tabBody(entry.tab)
          }))}
        />
        <CloseButton
          id="redeem_close"
          onClose={() => this.close()}
          uiTransform={{ positionType: 'absolute', position: { top: 0, right: 0 } }}
        />
      </UiEntity>
    )
  }

  private tabBody(tab: RedeemTab) {
    if (tab === 'cows') return this.cowsBody()
    if (tab === 'seasonal') return this.seasonalBody()
    if (tab === 'stats') return this.statsBody()
    return this.rewardsBody()
  }

  private statsBody() {
    const stats = getLocalPlayerStats()
    return (
      <Column
        key="stats_body"
        width="100%"
        flexGrow={1}
        spacing={STATS_CARD_GAP}
        justifyContent="center"
        alignItems="center"
      >
        {stats === null ? (
          <CenteredText
            key="stats_loading"
            value="Loading stats..."
            fontSize={REDEEM_SUMMARY_FONT_SIZE}
            fontColor={POPUP_COLOR_MUTED}
          />
        ) : (
          [
            // Gifts only grow at Christmas: the rest of the year the card stays for players who ate some.
            ...(IS_CHRISTMAS || stats.giftsEaten > 0
              ? [<StatCard key="stat_gifts" id="gifts" label="Gifts eaten?" value={stats.giftsEaten} />]
              : []),
            <StatCard key="stat_corn" id="corn" label="Corn eaten" value={stats.cornEaten} />,
            <StatCard key="stat_tabloids" id="tabloids" label="Tabloids read" value={stats.tabloidsRead} />,
            <StatCard key="stat_probes" id="probes" label="Cows probed" value={stats.probes} />,
            <StatCard key="stat_crashes" id="crashes" label="Times crashed" value={stats.crashes} />
          ]
        )}
      </Column>
    )
  }

  /** The cards for `kinds` in rows; `withCounts` adds how many of each this player has abducted. */
  private cowGrid(id: string, kinds: CowType[], cows: ReadonlyMap<string, CowTally> | null, withCounts: boolean) {
    return (
      <Column key={id} width="100%" height="auto" spacing={0} alignItems="center">
        {cowRows(kinds).map((row, index) => (
          <Row key={`${id}_row_${index}`} width="auto" height="auto" spacing={0} justifyContent="center">
            {row.map((cow) => {
              const tally = cow.placeholder === true ? undefined : cows?.get(cow.id)
              return (
                <CowCard
                  key={`cow_${cow.id}`}
                  cow={cow}
                  found={tally !== undefined && tally.count > 0}
                  golden={tally !== undefined && tally.golden > 0}
                  abducted={withCounts ? tally?.count ?? 0 : undefined}
                />
              )
            })}
          </Row>
        ))}
      </Column>
    )
  }

  /** Seasonal cows: how many this player has abducted in all, then a card for each kind with its own count. */
  private seasonalBody() {
    const cows = getLocalPlayerCows()
    const total = SEASONAL_COWS.reduce((sum, cow) => sum + (cows?.get(cow.id)?.count ?? 0), 0)
    return (
      <Column key="seasonal_body" width="100%" flexGrow={1} spacing={8} justifyContent="center" alignItems="center">
        {cows === null ? (
          <CenteredText
            key="seasonal_loading"
            value="Loading cows..."
            fontSize={REDEEM_SUMMARY_FONT_SIZE}
            fontColor={POPUP_COLOR_MUTED}
          />
        ) : (
          <Summary
            id="seasonal_total"
            count={`${total}`}
            label={total === 1 ? 'seasonal cow abducted' : 'seasonal cows abducted'}
            countColor={POPUP_COLOR_ACCENT}
          />
        )}
        {this.cowGrid('seasonal_cards', SEASONAL_COWS, cows, true)}
      </Column>
    )
  }

  private cowsBody() {
    const cows = getLocalPlayerCows()
    const kinds = COWS_TAB_COWS.filter((cow) => (cows?.get(cow.id)?.count ?? 0) > 0 && cow.placeholder !== true)
    const golden = kinds.filter((cow) => (cows?.get(cow.id)?.golden ?? 0) > 0).length
    return (
      <Column key="cows_body" width="100%" flexGrow={1} spacing={8} justifyContent="center" alignItems="center">
        {cows === null ? (
          <CenteredText
            key="cows_loading"
            value="Loading cows..."
            fontSize={REDEEM_SUMMARY_FONT_SIZE}
            fontColor={POPUP_COLOR_MUTED}
          />
        ) : (
          <Summary
            id="cows_total"
            count={`${kinds.length} / ${COWS_TAB_COWS.length}`}
            label={golden > 0 ? `cows found, ${golden} golden` : 'cows found'}
            countColor={POPUP_COLOR_ACCENT}
          />
        )}
        {this.cowGrid('cows_cards', COWS_TAB_COWS, cows, false)}
      </Column>
    )
  }

  private rewardsBody() {
    const samples = getLocalPlayerSamples()
    const { tiersReached } = sampleTierProgress(samples ?? 0)
    const marker = markerFraction(samples ?? 0)
    return (
      <Column key="redeem_body" width="100%" flexGrow={1} spacing={0} justifyContent="center" alignItems="center">
        {samples === null ? (
          <CenteredText
            key="redeem_loading"
            value="Loading samples..."
            fontSize={REDEEM_SUMMARY_FONT_SIZE}
            fontColor={POPUP_COLOR_MUTED}
          />
        ) : (
          <Summary
            id="redeem_total"
            count={`${samples}`}
            label={samples === 1 ? 'sample collected' : 'samples collected'}
            countColor={POPUP_COLOR_SAMPLE}
          />
        )}
        {/* Reward cards, each centered over its tier. */}
        <UiEntity
          key="redeem_cards"
          uiTransform={{ width: '100%', height: REDEEM_CARD_HEIGHT, margin: { top: REDEEM_CARD_GAP }, flexShrink: 0 }}
        >
          {SAMPLE_REWARD_TIERS.map((_, index) => (
            <RewardCard key={`reward_${index}`} index={index} unlocked={index < tiersReached} />
          ))}
        </UiEntity>
        {/* Track: the bar fills up to the marker; pips at each tier; the alien head on top. */}
        <UiEntity
          key="redeem_track"
          uiTransform={{
            width: '100%',
            height: REDEEM_MARKER_SIZE,
            margin: { top: REDEEM_CARD_GAP / 2 },
            flexShrink: 0
          }}
        >
          <ProgressBar
            key="redeem_track_bar"
            id="redeem_track_bar"
            value={marker}
            minValue={0}
            maxValue={1}
            height={REDEEM_TRACK_HEIGHT}
            fillColor={POPUP_COLOR_SAMPLE}
            backgroundColor={POPUP_COLOR_WELL}
            borderColor={POPUP_COLOR_EDGE}
            borderWidth={1}
            uiTransform={{
              positionType: 'absolute',
              position: { left: `${trackPercent(0)}%`, top: '50%' },
              width: `${100 - 2 * REDEEM_TRACK_INSET_PERCENT}%`,
              margin: { top: -REDEEM_TRACK_HEIGHT / 2 }
            }}
          />
          {SAMPLE_REWARD_TIERS.map((_, index) => (
            <TierPip key={`pip_${index}`} index={index} reached={index < tiersReached} />
          ))}
          <UiEntity
            key="redeem_marker"
            uiTransform={{
              positionType: 'absolute',
              position: { left: `${trackPercent(marker)}%`, top: 0 },
              width: REDEEM_MARKER_SIZE,
              height: REDEEM_MARKER_SIZE,
              margin: { left: -REDEEM_MARKER_SIZE / 2 }
            }}
            uiBackground={{ textureMode: 'stretch', texture: { src: REDEEM_MARKER_IMAGE } }}
          />
        </UiEntity>
        {samples !== null ? (
          <CenteredText
            key="redeem_next"
            value={nextUnlockText(samples)}
            fontSize={REDEEM_TEXT_FONT_SIZE}
            fontColor={POPUP_COLOR_MUTED}
          />
        ) : null}
        <DailyBonusCard />
      </Column>
    )
  }
}

export const redeemLayer = new RedeemLayer()
