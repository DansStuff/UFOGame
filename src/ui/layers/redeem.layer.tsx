import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import {
  Background,
  ButtonImageClose,
  ButtonText,
  Column,
  H2,
  Icon,
  Layer,
  ProgressBar,
  Row,
  Text,
  ZoneType,
  atlasIconsFontAwesome,
  getTheme
} from '@stom66/dcl-ui-component-kit'
import { COW_TYPES, type CowType } from '../../abduction/constants'
import { getLocalPlayerCows, getLocalPlayerSamples, sampleTierProgress } from '../../samples'
import { SAMPLE_REWARD_TIERS } from '../../samples/constants'
import { playSfx, withClick } from '../../sfx'
import {
  COWS_CARD_GAP,
  COWS_CARD_PADDING,
  COWS_CARD_WIDTH,
  COWS_GOLD_COLOR,
  COWS_NAME_FONT_SIZE,
  COWS_PER_ROW,
  COWS_PORTRAIT_SIZE,
  COWS_SILHOUETTE_COLOR,
  COWS_TEXT_FONT_SIZE,
  POPUP_PANEL_HEIGHT,
  POPUP_PANEL_WIDTH,
  REDEEM_CARD_GAP,
  REDEEM_CARD_HEIGHT,
  REDEEM_CARD_ICON_SIZE,
  REDEEM_CARD_WIDTH_PERCENT,
  REDEEM_HEADER_HEIGHT,
  REDEEM_MARKER_IMAGE,
  REDEEM_MARKER_SIZE,
  REDEEM_PADDING,
  REDEEM_TAB_GAP,
  REDEEM_TAB_HEIGHT,
  REDEEM_TAB_WIDTH,
  REDEEM_TEXT_FONT_SIZE,
  REDEEM_TICK_HEIGHT,
  REDEEM_TICK_WIDTH,
  REDEEM_TIER_PIP_SIZE,
  REDEEM_TOTAL_FONT_SIZE,
  REDEEM_TRACK_HEIGHT,
  REDEEM_TRACK_INSET_PERCENT
} from '../constants'

// MARK: Track math
// The track runs left to right across the window. Tiers sit at even steps along it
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
function trackLeft(fraction: number): `${number}%` {
  return `${REDEEM_TRACK_INSET_PERCENT + fraction * (100 - 2 * REDEEM_TRACK_INSET_PERCENT)}%`
}

/** Line under the track: what the next unlock needs. */
function nextUnlockText(samples: number): string {
  const { tiersReached, next } = sampleTierProgress(samples)
  if (next === null) return `All ${SAMPLE_REWARD_TIERS.length} rewards unlocked`
  const left = next - samples
  return `${left} more ${left === 1 ? 'sample' : 'samples'} to unlock reward ${tiersReached + 1}`
}

function dim(color: Color4, alpha: number): Color4 {
  return Color4.create(color.r, color.g, color.b, alpha)
}

// MARK: Pieces

/** One reward card above its tier on the track. Placeholder art: a lock or a check. */
function RewardCard(props: { key?: string; index: number; unlocked: boolean }) {
  const theme = getTheme()
  const threshold = SAMPLE_REWARD_TIERS[props.index]
  const left = REDEEM_TRACK_INSET_PERCENT + tierFraction(props.index) * (100 - 2 * REDEEM_TRACK_INSET_PERCENT)
  return (
    <Column
      key={`reward_card_${props.index}`}
      width={`${REDEEM_CARD_WIDTH_PERCENT}%`}
      height={REDEEM_CARD_HEIGHT}
      spacing={REDEEM_CARD_GAP}
      justifyContent="center"
      alignItems="center"
      uiTransform={{
        positionType: 'absolute',
        position: { left: `${left - REDEEM_CARD_WIDTH_PERCENT / 2}%`, top: 0 }
      }}
    >
      <Background
        key={`reward_card_${props.index}_chrome`}
        backgroundColor={props.unlocked ? theme.colors.primary : theme.colors.dark}
        borderColor={props.unlocked ? theme.colors.secondary : dim(theme.colors.light, 0.25)}
        borderRadius={theme.border.radiusSmall}
      />
      <Text
        key={`reward_card_${props.index}_title`}
        value={`Reward ${props.index + 1}`}
        fontSize={REDEEM_TEXT_FONT_SIZE}
        fontColor={props.unlocked ? theme.colors.light : dim(theme.colors.light, 0.6)}
        textAlign="middle-center"
      />
      <Icon
        key={`reward_card_${props.index}_icon`}
        src={atlasIconsFontAwesome.source}
        uvs={props.unlocked ? atlasIconsFontAwesome.uv.circleCheck : atlasIconsFontAwesome.uv.lock}
        width={REDEEM_CARD_ICON_SIZE}
        height={REDEEM_CARD_ICON_SIZE}
        iconColor={props.unlocked ? theme.colors.secondary : dim(theme.colors.light, 0.4)}
      />
      <Text
        key={`reward_card_${props.index}_need`}
        value={`${threshold} samples`}
        fontSize={REDEEM_TEXT_FONT_SIZE}
        fontColor={dim(theme.colors.light, props.unlocked ? 0.9 : 0.6)}
        textAlign="middle-center"
      />
    </Column>
  )
}

/** A square on the track at a tier, filled once it is reached. */
function TierPip(props: { key?: string; index: number; reached: boolean }) {
  const theme = getTheme()
  return (
    <UiEntity
      key={`tier_pip_${props.index}`}
      uiTransform={{
        positionType: 'absolute',
        position: { left: trackLeft(tierFraction(props.index)), top: '50%' },
        width: REDEEM_TIER_PIP_SIZE,
        height: REDEEM_TIER_PIP_SIZE,
        margin: { left: -REDEEM_TIER_PIP_SIZE / 2, top: -REDEEM_TIER_PIP_SIZE / 2 },
        borderWidth: 3,
        borderColor: theme.colors.secondary,
        borderRadius: 4
      }}
      uiBackground={{ color: props.reached ? theme.colors.secondary : theme.colors.dark }}
    />
  )
}

/** Vertical tick closing one end of the track. */
function TrackTick(props: { key?: string; id: string; fraction: number }) {
  const theme = getTheme()
  return (
    <UiEntity
      key={props.id}
      uiTransform={{
        positionType: 'absolute',
        position: { left: trackLeft(props.fraction), top: '50%' },
        width: REDEEM_TICK_WIDTH,
        height: REDEEM_TICK_HEIGHT,
        margin: { left: -REDEEM_TICK_WIDTH / 2, top: -REDEEM_TICK_HEIGHT / 2 }
      }}
      uiBackground={{ color: theme.colors.secondary }}
    />
  )
}

// MARK: Cows tab

const GOLD = Color4.create(COWS_GOLD_COLOR.r, COWS_GOLD_COLOR.g, COWS_GOLD_COLOR.b, COWS_GOLD_COLOR.a)
const SILHOUETTE = Color4.create(COWS_SILHOUETTE_COLOR.r, COWS_SILHOUETTE_COLOR.g, COWS_SILHOUETTE_COLOR.b, COWS_SILHOUETTE_COLOR.a)

/** Every kind of cow, commonest first. */
function cowsByRarity(): CowType[] {
  return [...COW_TYPES].sort((a, b) => a.oneIn - b.oneIn)
}

/**
 * One kind of cow: its portrait (golden once found golden, a silhouette until found), its name ("???" until
 * found) and how rare it is.
 */
function CowCard(props: { key?: string; cow: CowType; found: boolean; golden: boolean }) {
  const theme = getTheme()
  const { cow, found, golden } = props
  const id = `cow_card_${cow.id}`
  return (
    <Column
      key={id}
      width={COWS_CARD_WIDTH}
      height="auto"
      spacing={4}
      padding={COWS_CARD_PADDING}
      alignItems="center"
      uiTransform={{ margin: COWS_CARD_GAP / 2 }}
    >
      <Background
        key={`${id}_chrome`}
        backgroundColor={found ? theme.colors.primary : theme.colors.dark}
        borderColor={golden ? GOLD : found ? theme.colors.secondary : dim(theme.colors.light, 0.25)}
        borderRadius={theme.border.radiusSmall}
      />
      <UiEntity
        key={`${id}_portrait`}
        uiTransform={{ width: COWS_PORTRAIT_SIZE, height: COWS_PORTRAIT_SIZE }}
        uiBackground={{
          textureMode: 'stretch',
          texture: { src: golden ? cow.portraitGolden : cow.portrait },
          color: found ? Color4.White() : SILHOUETTE
        }}
      />
      <Text
        key={`${id}_name`}
        value={found ? cow.name : '???'}
        fontSize={COWS_NAME_FONT_SIZE}
        fontColor={golden ? GOLD : found ? theme.colors.light : dim(theme.colors.light, 0.6)}
        textAlign="middle-center"
      />
      <Text
        key={`${id}_rarity`}
        value={golden ? `1 in ${cow.oneIn} · Golden` : `1 in ${cow.oneIn}`}
        fontSize={COWS_TEXT_FONT_SIZE}
        fontColor={golden ? GOLD : dim(theme.colors.light, found ? 0.85 : 0.5)}
        textAlign="middle-center"
      />
    </Column>
  )
}

/** The cards in rows of COWS_PER_ROW, commonest first. */
function cowRows(): CowType[][] {
  const cows = cowsByRarity()
  const rows: CowType[][] = []
  for (let i = 0; i < cows.length; i += COWS_PER_ROW) rows.push(cows.slice(i, i + COWS_PER_ROW))
  return rows
}

function cowsSummary(cows: ReadonlyMap<string, boolean>): string {
  const kinds = COW_TYPES.filter((cow) => cows.has(cow.id))
  const golden = kinds.filter((cow) => cows.get(cow.id) === true).length
  return `${kinds.length} of ${COW_TYPES.length} cows found${golden > 0 ? `, ${golden} golden` : ''}`
}

// MARK: Tabs

type RedeemTab = 'rewards' | 'cows'

const TABS: Array<{ tab: RedeemTab; label: string; title: string }> = [
  { tab: 'rewards', label: 'Rewards', title: 'Redeem Samples' },
  { tab: 'cows', label: 'Cows', title: 'Cow Collection' }
]

/**
 * One tab button. The kit keeps a button's fill per id from its first render, so a selected and an unselected tab
 * use different ids to show their own fill at once.
 */
function TabButton(props: { key?: string; label: string; selected: boolean; onClick: () => void }) {
  const theme = getTheme()
  return (
    <ButtonText
      id={`tab_${props.label}_${props.selected ? 'on' : 'off'}`}
      textLabel={props.label}
      width={REDEEM_TAB_WIDTH}
      height={REDEEM_TAB_HEIGHT}
      fontSize={REDEEM_TEXT_FONT_SIZE}
      fontColor={props.selected ? theme.colors.dark : theme.colors.light}
      backgroundColor={props.selected ? theme.colors.secondary : theme.colors.primary}
      borderColor={theme.colors.secondary}
      callback={props.onClick}
    />
  )
}

// MARK: RedeemLayer
/**
 * The cow window, POPUP_PANEL_WIDTH x POPUP_PANEL_HEIGHT centered on the FullScreen zone, opened from the
 * top-right cow button, with two tabs. Rewards, laid out like a battle pass: a reward card per tier above a
 * track, with the alien head marking this player's progress along it (`samples/`); the cards are placeholders,
 * and redeeming is not built yet. Cows: a card per kind of cow (`COW_TYPES`) with its portrait, name and
 * rarity, golden once this player has found it golden, a silhouette until found (`getLocalPlayerCows`).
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

  private tab: RedeemTab = 'rewards'

  open(): void {
    if (this.isOpen) return
    playSfx('uiWhooshIn')
    this.show()
  }

  close(): void {
    if (!this.isOpen) return
    playSfx('uiWhooshOut')
    this.hide()
  }

  protected body() {
    const theme = getTheme()
    const title = TABS.find((entry) => entry.tab === this.tab)?.title ?? ''
    return (
      <Column
        key="redeem_window"
        width={POPUP_PANEL_WIDTH}
        height={POPUP_PANEL_HEIGHT}
        spacing={0}
        padding={REDEEM_PADDING}
        alignItems="flex-start"
        pointerFilter="block"
      >
        <Background key="redeem_chrome" borderColor={theme.colors.secondary} borderRadius={theme.border.radiusSmall} />
        <Row
          key="redeem_header"
          height={REDEEM_HEADER_HEIGHT}
          spacing={0}
          justifyContent="space-between"
          alignItems="center"
        >
          <H2 key="redeem_title" value={title} fontColor={theme.colors.light} alignSelf="center" />
          <ButtonImageClose key="btn_redeem_close" id="btn_redeem_close" callback={withClick(() => this.close())} />
        </Row>
        <Row key="redeem_tabs" height={REDEEM_TAB_HEIGHT} spacing={REDEEM_TAB_GAP} alignItems="center">
          {TABS.map((entry) => (
            <TabButton
              key={`redeem_tab_${entry.tab}`}
              label={entry.label}
              selected={entry.tab === this.tab}
              onClick={withClick(() => {
                this.tab = entry.tab
              })}
            />
          ))}
        </Row>
        {this.tab === 'cows' ? this.cowsBody() : this.rewardsBody()}
      </Column>
    )
  }

  private cowsBody() {
    const theme = getTheme()
    const cows = getLocalPlayerCows()
    return (
      <Column key="cows_body" width="100%" flexGrow={1} spacing={0} justifyContent="center" alignItems="center">
        <Text
          key="cows_total"
          value={cows === null ? 'Loading cows...' : cowsSummary(cows)}
          fontSize={REDEEM_TOTAL_FONT_SIZE}
          fontColor={theme.colors.light}
          textAlign="middle-center"
        />
        <Column key="cows_cards" width="100%" height="auto" spacing={0} alignItems="center">
          {cowRows().map((row, index) => (
            <Row key={`cows_row_${index}`} width="auto" height="auto" spacing={0} justifyContent="center">
              {row.map((cow) => (
                <CowCard
                  key={`cow_${cow.id}`}
                  cow={cow}
                  found={cows?.has(cow.id) === true && cow.placeholder !== true}
                  golden={cows?.get(cow.id) === true && cow.placeholder !== true}
                />
              ))}
            </Row>
          ))}
        </Column>
      </Column>
    )
  }

  private rewardsBody() {
    const theme = getTheme()
    const samples = getLocalPlayerSamples()
    const { tiersReached } = sampleTierProgress(samples ?? 0)
    const marker = markerFraction(samples ?? 0)
    return (
      <Column key="redeem_body" width="100%" flexGrow={1} spacing={0} justifyContent="center" alignItems="center">
        <Text
          key="redeem_total"
          value={samples === null ? 'Loading samples...' : `${samples} ${samples === 1 ? 'sample' : 'samples'} collected`}
          fontSize={REDEEM_TOTAL_FONT_SIZE}
          fontColor={theme.colors.light}
          textAlign="middle-center"
        />
        {/* Reward cards, each centered over its tier. */}
        <UiEntity
          key="redeem_cards"
          uiTransform={{ width: '100%', height: REDEEM_CARD_HEIGHT, margin: { top: REDEEM_PADDING } }}
        >
          {SAMPLE_REWARD_TIERS.map((_, index) => (
            <RewardCard key={`reward_${index}`} index={index} unlocked={index < tiersReached} />
          ))}
        </UiEntity>
        {/* Track: the bar fills up to the marker; pips at each tier; the alien head on top. */}
        <UiEntity
          key="redeem_track"
          uiTransform={{ width: '100%', height: REDEEM_MARKER_SIZE, margin: { top: REDEEM_PADDING / 2 } }}
        >
          <ProgressBar
            key="redeem_track_bar"
            id="redeem_track_bar"
            value={marker}
            minValue={0}
            maxValue={1}
            height={REDEEM_TRACK_HEIGHT}
            fillColor={theme.colors.secondary}
            uiTransform={{
              positionType: 'absolute',
              position: { left: trackLeft(0), top: '50%' },
              width: `${100 - 2 * REDEEM_TRACK_INSET_PERCENT}%`,
              margin: { top: -REDEEM_TRACK_HEIGHT / 2 }
            }}
          />
          <TrackTick key="tick_start" id="redeem_tick_start" fraction={0} />
          <TrackTick key="tick_end" id="redeem_tick_end" fraction={1} />
          {SAMPLE_REWARD_TIERS.map((_, index) => (
            <TierPip key={`pip_${index}`} index={index} reached={index < tiersReached} />
          ))}
          <UiEntity
            key="redeem_marker"
            uiTransform={{
              positionType: 'absolute',
              position: { left: trackLeft(marker), top: 0 },
              width: REDEEM_MARKER_SIZE,
              height: REDEEM_MARKER_SIZE,
              margin: { left: -REDEEM_MARKER_SIZE / 2 }
            }}
            uiBackground={{ textureMode: 'stretch', texture: { src: REDEEM_MARKER_IMAGE } }}
          />
        </UiEntity>
        <Text
          key="redeem_next"
          value={samples === null ? '' : nextUnlockText(samples)}
          fontSize={REDEEM_TEXT_FONT_SIZE}
          fontColor={theme.colors.light}
          textAlign="middle-center"
          uiTransform={{ margin: { top: REDEEM_PADDING / 2 } }}
        />
      </Column>
    )
  }
}

export const redeemLayer = new RedeemLayer()
