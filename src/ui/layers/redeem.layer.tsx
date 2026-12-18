import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import {
  Background,
  Column,
  Icon,
  Layer,
  ProgressBar,
  Row,
  setActiveTab,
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
  sampleGoalProgress,
  type LocalDailyBonus
} from '../../samples'
import { DAILY_BONUS_FIRST, DAILY_BONUS_MAX, DAILY_BONUS_STEP, SAMPLE_REWARD_GOAL } from '../../samples/constants'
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
  REDEEM_CARD_RADIUS,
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
  REDEEM_GOAL_BADGE_ICON_SIZE,
  REDEEM_GOAL_BADGE_SIZE,
  REDEEM_GOAL_BAR_FONT_SIZE,
  REDEEM_GOAL_BAR_HEIGHT,
  REDEEM_GOAL_LINE_GAP,
  REDEEM_GOAL_PADDING,
  REDEEM_GOAL_PORTRAIT_SIZE,
  REDEEM_GOAL_SECTION_GAP,
  REDEEM_GOAL_TAGLINE_FONT_SIZE,
  REDEEM_GOAL_TITLE_FONT_SIZE,
  REDEEM_GOAL_WIDTH_PERCENT,
  REDEEM_REWARD_IMAGE,
  REDEEM_REWARD_NAME,
  REDEEM_REWARD_TAGLINE,
  REDEEM_PILL_HEIGHT,
  REDEEM_SMALL_FONT_SIZE,
  REDEEM_SOON_COLOR,
  REDEEM_SOON_LINE_GAP,
  REDEEM_SOON_SHOWN,
  REDEEM_SOON_TEXT,
  REDEEM_SOON_TEXT_FONT_SIZE,
  REDEEM_SOON_TITLE,
  REDEEM_SOON_TITLE_FONT_SIZE,
  REDEEM_SUMMARY_FONT_SIZE,
  REDEEM_TAB_FONT_SIZE,
  REDEEM_TAB_HEIGHT,
  REDEEM_TEXT_FONT_SIZE,
  REDEEM_WINDOW_HEIGHT,
  REDEEM_WINDOW_WIDTH,
  STATS_CARD_GAP,
  STATS_CARD_HEIGHT,
  STATS_CARD_PADDING_X,
  STATS_CARD_WIDTH
} from '../constants'
import { popupBackdropLayer } from './popupBackdrop.layer'
import { CenteredText, CloseButton } from './popupParts'

// MARK: Goal text

/** "3,000". */
function formatCount(n: number): string {
  return `${Math.floor(n)}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/**
 * Line under the goal bar: what is still needed, or that the reward is earned. The wearable is not out yet, so it is
 * not redeemed in game: wallets that reach the goal are read from the saves and sent it once it is available.
 */
function goalStatusText(samples: number): string {
  const { left, reached } = sampleGoalProgress(samples)
  if (reached) return `Earned! It will be sent to your wallet once it's available`
  return `${formatCount(left)} more ${left === 1 ? 'sample' : 'samples'} to earn it`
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

/** Left-aligned text sized to its words, for the goal card. */
function GoalText(props: { key?: string; id: string; value: string; fontSize: number; fontColor: Color4 }) {
  return (
    <Text
      key={props.id}
      value={props.value}
      fontSize={props.fontSize}
      fontColor={props.fontColor}
      textAlign="middle-left"
      textWrap="nowrap"
      uiTransform={{ width: 'auto', flexShrink: 0 }}
    />
  )
}

/**
 * The one reward: the wearable's thumbnail on a violet backing with a lock badge (a gift once unlocked), then its
 * name, tagline, a bar filling toward SAMPLE_REWARD_GOAL with this player's count on it, and what is left to go.
 * `samples` is null while this player's save loads.
 */
function GoalCard(props: { key?: string; samples: number | null }) {
  const { samples } = props
  const { fraction, reached } = sampleGoalProgress(samples ?? 0)
  const badge = REDEEM_GOAL_BADGE_SIZE
  const barText =
    samples === null
      ? 'Loading samples...'
      : reached
        ? `${formatCount(samples)} samples`
        : `${formatCount(samples)} / ${formatCount(SAMPLE_REWARD_GOAL)} samples`
  return (
    <UiEntity
      key="goal_card"
      uiTransform={{
        width: `${REDEEM_GOAL_WIDTH_PERCENT}%`,
        height: 'auto',
        padding: REDEEM_GOAL_PADDING,
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: REDEEM_CARD_RADIUS,
        borderWidth: 2,
        borderColor: reached ? POPUP_COLOR_ACCENT : POPUP_COLOR_EDGE,
        flexShrink: 0
      }}
      uiBackground={{ color: POPUP_COLOR_CARD }}
    >
      <UiEntity
        key="goal_portrait"
        uiTransform={{
          width: REDEEM_GOAL_PORTRAIT_SIZE,
          height: REDEEM_GOAL_PORTRAIT_SIZE,
          borderRadius: REDEEM_CARD_RADIUS - 4,
          margin: { right: REDEEM_GOAL_SECTION_GAP },
          flexShrink: 0
        }}
        uiBackground={{ color: COWS_PORTRAIT_BACKING }}
      >
        <UiEntity
          key="goal_portrait_image"
          uiTransform={{ width: '100%', height: '100%' }}
          uiBackground={{ textureMode: 'stretch', texture: { src: REDEEM_REWARD_IMAGE } }}
        />
        <UiEntity
          key="goal_badge"
          uiTransform={{
            positionType: 'absolute',
            position: { top: -badge / 4, right: -badge / 4 },
            width: badge,
            height: badge,
            borderRadius: badge / 2,
            borderWidth: 2,
            borderColor: reached ? POPUP_COLOR_ACCENT : POPUP_COLOR_EDGE,
            alignItems: 'center',
            justifyContent: 'center'
          }}
          uiBackground={{ color: POPUP_COLOR_WELL }}
        >
          <Icon
            key="goal_badge_icon"
            src={atlasIconsFontAwesome.source}
            uvs={reached ? atlasIconsFontAwesome.uv.gift : atlasIconsFontAwesome.uv.lock}
            width={REDEEM_GOAL_BADGE_ICON_SIZE}
            height={REDEEM_GOAL_BADGE_ICON_SIZE}
            iconColor={reached ? POPUP_COLOR_ACCENT : POPUP_COLOR_MUTED}
          />
        </UiEntity>
      </UiEntity>
      <Column
        key="goal_info"
        width="auto"
        height="auto"
        spacing={REDEEM_GOAL_LINE_GAP}
        alignItems="flex-start"
        justifyContent="center"
        uiTransform={{ flexGrow: 1, flexShrink: 1 }}
      >
        <GoalText
          id="goal_kicker"
          value={reached ? 'Wearable earned' : 'Wearable reward'}
          fontSize={REDEEM_SMALL_FONT_SIZE + 2}
          fontColor={reached ? POPUP_COLOR_ACCENT : POPUP_COLOR_MUTED}
        />
        <GoalText
          id="goal_name"
          value={REDEEM_REWARD_NAME}
          fontSize={REDEEM_GOAL_TITLE_FONT_SIZE}
          fontColor={reached ? POPUP_COLOR_ACCENT : POPUP_COLOR_TEXT}
        />
        <GoalText
          id="goal_tagline"
          value={REDEEM_REWARD_TAGLINE}
          fontSize={REDEEM_GOAL_TAGLINE_FONT_SIZE}
          fontColor={POPUP_COLOR_GOLD}
        />
        <ProgressBar
          key="goal_bar"
          id="goal_bar"
          value={fraction}
          minValue={0}
          maxValue={1}
          width="100%"
          height={REDEEM_GOAL_BAR_HEIGHT}
          fillColor={reached ? POPUP_COLOR_ACCENT : POPUP_COLOR_SAMPLE}
          backgroundColor={POPUP_COLOR_WELL}
          borderColor={POPUP_COLOR_EDGE}
          borderWidth={1}
          uiTransform={{ margin: { top: REDEEM_GOAL_LINE_GAP }, flexShrink: 0 }}
        >
          <CenteredText
            key="goal_bar_text"
            value={barText}
            fontSize={REDEEM_GOAL_BAR_FONT_SIZE}
            fontColor={reached ? POPUP_COLOR_ON_ACCENT : POPUP_COLOR_TEXT}
          />
        </ProgressBar>
        {samples !== null ? (
          <GoalText
            id="goal_status"
            value={goalStatusText(samples)}
            fontSize={REDEEM_TEXT_FONT_SIZE}
            fontColor={reached ? POPUP_COLOR_ACCENT : POPUP_COLOR_MUTED}
          />
        ) : null}
      </Column>
    </UiEntity>
  )
}

// MARK: Coming soon

/**
 * See-through cover over the whole Rewards tab with a two-line note while the reward awaits approval, and under it, in
 * gold, this player's progress toward SAMPLE_REWARD_GOAL (left out while the save loads).
 */
function ComingSoonCover(props: { samples: number | null }) {
  return (
    <UiEntity
      key="soon_cover"
      uiTransform={{
        positionType: 'absolute',
        position: { top: 0, left: 0 },
        width: '100%',
        height: '100%',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center'
      }}
      uiBackground={{ color: REDEEM_SOON_COLOR }}
    >
      <CenteredText
        key="soon_title"
        value={REDEEM_SOON_TITLE}
        fontSize={REDEEM_SOON_TITLE_FONT_SIZE}
        fontColor={POPUP_COLOR_ACCENT}
      />
      <UiEntity key="soon_gap" uiTransform={{ width: 1, height: REDEEM_SOON_LINE_GAP, flexShrink: 0 }} />
      <CenteredText
        key="soon_text"
        value={REDEEM_SOON_TEXT}
        fontSize={REDEEM_SOON_TEXT_FONT_SIZE}
        fontColor={POPUP_COLOR_TEXT}
      />
      {props.samples !== null ? (
        <CenteredText
          key="soon_progress"
          value={`You're at ${formatCount(props.samples)}/${formatCount(SAMPLE_REWARD_GOAL)} samples`}
          fontSize={REDEEM_SOON_TEXT_FONT_SIZE}
          fontColor={POPUP_COLOR_GOLD}
        />
      ) : null}
    </UiEntity>
  )
}

// MARK: Daily bonus

/** Streak days with a chip of their own: day 1 at DAILY_BONUS_FIRST up to the first day at DAILY_BONUS_MAX. */
const DAILY_CHIP_DAYS = Math.max(1, Math.ceil((DAILY_BONUS_MAX - DAILY_BONUS_FIRST) / DAILY_BONUS_STEP) + 1)

/** "05:12:09". */
export function formatCountdown(ms: number): string {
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

export type RedeemTab = 'rewards' | 'cows' | 'seasonal' | 'stats'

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
 * Rewards: one goal, the alien head wearable (`GoalCard`: its thumbnail, name, tagline and a bar filling toward
 * SAMPLE_REWARD_GOAL with this player's samples, `samples/`), and the daily bonus card under it (`DailyBonusCard`:
 * ready or claimed, the streak, the countdown to 00:00 UTC); redeeming is not built yet, and while REDEEM_SOON_SHOWN
 * a see-through cover says the reward is coming and shows this player's progress (`ComingSoonCover`). Cows: a
 * card per kind of cow in play this season (`cowInSeason`: a holiday kind only in its season) with its portrait, name
 * and rarity, golden once this player has found it golden, a silhouette until found (`getLocalPlayerCows`). Seasonal,
 * only while there is a holiday kind (`season`), all year: how many seasonal cows this player has abducted in all,
 * and the holiday kinds' cards again with how many of each. Stats: a card per lifetime count from this player's save
 * (`getLocalPlayerStats`): gifts eaten (at Christmas, or once some were eaten), corn eaten, tabloids read, cows
 * probed and times crashed.
 */
class RedeemLayer extends Layer {
  private switchingTab = false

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

  /** Opens on `tab` (the last tab shown, or Rewards, without one), or switches an open window to it. */
  open(tab?: RedeemTab): void {
    if (tab !== undefined) {
      // setActiveTab calls onChange, which clicks for a tab press; this switch already clicked on the HUD button.
      this.switchingTab = true
      setActiveTab(TABS_ID, tab)
      this.switchingTab = false
    }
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
          onChange={() => {
            if (!this.switchingTab) playSfx('uiClick')
          }}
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
    return (
      <Column key="redeem_body" width="100%" flexGrow={1} spacing={0} justifyContent="center" alignItems="center">
        <GoalCard samples={getLocalPlayerSamples()} />
        <DailyBonusCard />
        {REDEEM_SOON_SHOWN ? <ComingSoonCover samples={getLocalPlayerSamples()} /> : null}
      </Column>
    )
  }
}

export const redeemLayer = new RedeemLayer()
