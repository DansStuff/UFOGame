import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import {
  Backdrop,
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
import { COW_TYPES, type CowType } from '../../abduction/constants'
import { getLocalPlayerCows, getLocalPlayerSamples, sampleTierProgress } from '../../samples'
import { SAMPLE_REWARD_TIERS } from '../../samples/constants'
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
  REDEEM_BACKDROP_OPACITY,
  REDEEM_CARD_GAP,
  REDEEM_CARD_HEIGHT,
  REDEEM_CARD_ICON_SIZE,
  REDEEM_CARD_RADIUS,
  REDEEM_CARD_WIDTH_PERCENT,
  REDEEM_CLOSE_ICON_SIZE,
  REDEEM_CLOSE_SIZE,
  REDEEM_COLOR_ACCENT,
  REDEEM_COLOR_CARD,
  REDEEM_COLOR_CARD_LOCKED,
  REDEEM_COLOR_CLOSE_HOVER,
  REDEEM_COLOR_EDGE,
  REDEEM_COLOR_GOLD,
  REDEEM_COLOR_MUTED,
  REDEEM_COLOR_PANEL,
  REDEEM_COLOR_SAMPLE,
  REDEEM_COLOR_TEXT,
  REDEEM_COLOR_WELL,
  REDEEM_MARKER_IMAGE,
  REDEEM_MARKER_SIZE,
  REDEEM_PILL_HEIGHT,
  REDEEM_SMALL_FONT_SIZE,
  REDEEM_SUMMARY_FONT_SIZE,
  REDEEM_TEXT_FONT_SIZE,
  REDEEM_TIER_PIP_SIZE,
  REDEEM_TRACK_HEIGHT,
  REDEEM_TRACK_INSET_PERCENT,
  REDEEM_WINDOW_HEIGHT,
  REDEEM_WINDOW_WIDTH
} from '../constants'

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

/**
 * Text sized to its words and centered in its column. The kit's Text fills its parent's width, and the
 * Explorer then draws `middle-center` text from the left, so centered text must not fill.
 */
function CenteredText(props: { key?: string; value: string; fontSize: number; fontColor: Color4 }) {
  return (
    <Text
      value={props.value}
      fontSize={props.fontSize}
      fontColor={props.fontColor}
      textAlign="middle-center"
      textWrap="nowrap"
      uiTransform={{ width: 'auto', alignSelf: 'center' }}
    />
  )
}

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
      uiBackground={{ color: REDEEM_COLOR_WELL }}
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
        fontColor={REDEEM_COLOR_TEXT}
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
        backgroundColor={props.unlocked ? REDEEM_COLOR_CARD : REDEEM_COLOR_CARD_LOCKED}
        borderColor={props.unlocked ? REDEEM_COLOR_ACCENT : REDEEM_COLOR_EDGE}
        borderRadius={REDEEM_CARD_RADIUS}
        borderWidth={2}
      />
      <CenteredText
        key={`${id}_title`}
        value={`Reward ${props.index + 1}`}
        fontSize={REDEEM_TEXT_FONT_SIZE}
        fontColor={props.unlocked ? REDEEM_COLOR_TEXT : REDEEM_COLOR_MUTED}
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
        uiBackground={{ color: REDEEM_COLOR_WELL }}
      >
        <Icon
          key={`${id}_icon`}
          src={atlasIconsFontAwesome.source}
          uvs={props.unlocked ? atlasIconsFontAwesome.uv.gift : atlasIconsFontAwesome.uv.lock}
          width={REDEEM_CARD_ICON_SIZE}
          height={REDEEM_CARD_ICON_SIZE}
          iconColor={props.unlocked ? REDEEM_COLOR_ACCENT : REDEEM_COLOR_EDGE}
        />
      </UiEntity>
      <Pill
        id={`${id}_need`}
        value={`${threshold} samples`}
        fontColor={props.unlocked ? REDEEM_COLOR_ACCENT : REDEEM_COLOR_MUTED}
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
        borderColor: props.reached ? REDEEM_COLOR_SAMPLE : REDEEM_COLOR_EDGE,
        borderRadius: REDEEM_TIER_PIP_SIZE / 2
      }}
      uiBackground={{ color: props.reached ? REDEEM_COLOR_SAMPLE : REDEEM_COLOR_WELL }}
    />
  )
}

// MARK: Cows tab

/** Every kind of cow, commonest first. */
function cowsByRarity(): CowType[] {
  return [...COW_TYPES].sort((a, b) => a.oneIn - b.oneIn)
}

/**
 * One kind of cow: its portrait (golden once found golden, a silhouette until found), its name ("???" until
 * found) and how rare it is.
 */
function CowCard(props: { key?: string; cow: CowType; found: boolean; golden: boolean }) {
  const { cow, found, golden } = props
  const id = `cow_card_${cow.id}`
  const trim = golden ? REDEEM_COLOR_GOLD : found ? REDEEM_COLOR_ACCENT : REDEEM_COLOR_EDGE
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
        backgroundColor={found ? REDEEM_COLOR_CARD : REDEEM_COLOR_CARD_LOCKED}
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
        fontColor={golden ? REDEEM_COLOR_GOLD : found ? REDEEM_COLOR_TEXT : REDEEM_COLOR_MUTED}
      />
      <Pill
        id={`${id}_rarity`}
        value={golden ? `1 in ${cow.oneIn} · Golden` : `1 in ${cow.oneIn}`}
        fontColor={golden ? REDEEM_COLOR_GOLD : found ? REDEEM_COLOR_ACCENT : REDEEM_COLOR_MUTED}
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

// MARK: Tabs

type RedeemTab = 'rewards' | 'cows'

const TABS_ID = 'redeem_tabs'

const TABS: Array<{ tab: RedeemTab; label: string }> = [
  { tab: 'rewards', label: 'Rewards' },
  { tab: 'cows', label: 'Cows' }
]

// MARK: RedeemLayer
/**
 * The cow window, opened from the top-right cow button: the kit's Tabs, REDEEM_WINDOW_WIDTH x
 * REDEEM_WINDOW_HEIGHT, centered over a dimmed backdrop that closes it when clicked, with a round close button
 * at the right end of the tab row. No frame or title of its own; the tabs name what is shown.
 * Rewards, laid out like a battle pass: a reward card per tier above a track, with the alien head marking this
 * player's progress along it (`samples/`); the cards are placeholders, and redeeming is not built yet. Cows: a
 * card per kind of cow (`COW_TYPES`) with its portrait, name and rarity, golden once this player has found it
 * golden, a silhouette until found (`getLocalPlayerCows`).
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

  private closeHovered = false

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
    return [
      <Backdrop key="redeem_backdrop" opacity={REDEEM_BACKDROP_OPACITY} onClick={() => this.close()} />,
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
          backgroundColor={REDEEM_COLOR_PANEL}
          uiTransform={{ flexGrow: 1 }}
          onChange={() => playSfx('uiClick')}
          tabs={TABS.map((entry) => ({
            id: entry.tab,
            label: entry.label,
            content: () => (entry.tab === 'cows' ? this.cowsBody() : this.rewardsBody())
          }))}
        />
        {this.closeButton()}
      </UiEntity>
    ]
  }

  /** Round close button at the right end of the tab row, lined up with the tabs. */
  private closeButton() {
    const close = () => {
      playSfx('uiClick')
      this.close()
    }
    return (
      <UiEntity
        key="redeem_close"
        uiTransform={{
          positionType: 'absolute',
          position: { top: 0, right: 0 },
          width: REDEEM_CLOSE_SIZE,
          height: REDEEM_CLOSE_SIZE,
          borderRadius: REDEEM_CLOSE_SIZE / 2,
          borderWidth: 2,
          borderColor: this.closeHovered ? REDEEM_COLOR_CLOSE_HOVER : REDEEM_COLOR_EDGE,
          alignItems: 'center',
          justifyContent: 'center',
          pointerFilter: 'block'
        }}
        uiBackground={{ color: this.closeHovered ? REDEEM_COLOR_CLOSE_HOVER : REDEEM_COLOR_PANEL }}
        onMouseEnter={() => {
          this.closeHovered = true
        }}
        onMouseLeave={() => {
          this.closeHovered = false
        }}
        onMouseDown={() => {
          if (isMobile()) close()
        }}
        onMouseUp={() => {
          if (!isMobile()) close()
        }}
      >
        <Icon
          key="redeem_close_icon"
          src={atlasIconsFontAwesome.source}
          uvs={atlasIconsFontAwesome.uv.xmark}
          width={REDEEM_CLOSE_ICON_SIZE}
          height={REDEEM_CLOSE_ICON_SIZE}
          iconColor={REDEEM_COLOR_TEXT}
        />
      </UiEntity>
    )
  }

  private cowsBody() {
    const cows = getLocalPlayerCows()
    const kinds = COW_TYPES.filter((cow) => cows?.has(cow.id) === true && cow.placeholder !== true)
    const golden = kinds.filter((cow) => cows?.get(cow.id) === true).length
    return (
      <Column key="cows_body" width="100%" flexGrow={1} spacing={8} justifyContent="center" alignItems="center">
        {cows === null ? (
          <CenteredText
            key="cows_loading"
            value="Loading cows..."
            fontSize={REDEEM_SUMMARY_FONT_SIZE}
            fontColor={REDEEM_COLOR_MUTED}
          />
        ) : (
          <Summary
            id="cows_total"
            count={`${kinds.length} / ${COW_TYPES.length}`}
            label={golden > 0 ? `cows found, ${golden} golden` : 'cows found'}
            countColor={REDEEM_COLOR_ACCENT}
          />
        )}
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
            fontColor={REDEEM_COLOR_MUTED}
          />
        ) : (
          <Summary
            id="redeem_total"
            count={`${samples}`}
            label={samples === 1 ? 'sample collected' : 'samples collected'}
            countColor={REDEEM_COLOR_SAMPLE}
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
            fillColor={REDEEM_COLOR_SAMPLE}
            backgroundColor={REDEEM_COLOR_WELL}
            borderColor={REDEEM_COLOR_EDGE}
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
            fontColor={REDEEM_COLOR_MUTED}
          />
        ) : null}
      </Column>
    )
  }
}

export const redeemLayer = new RedeemLayer()
