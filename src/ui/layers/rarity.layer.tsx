import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Background, Column, Layer, Row, Text, ZoneType } from '@stom66/dcl-ui-component-kit'
import { cowLuck } from '../../abduction/models'
import { COW_LUCK_MAX, COW_LUCK_PER_EXTRA_PLAYER } from '../../abduction/constants'
import { crewPlayerCount } from '../../player/crew'
import { playSfx } from '../../sfx'
import { popupBackdropLayer } from './popupBackdrop.layer'
import { CenteredText, CloseButton } from './popupParts'
import {
  POPUP_COLOR_ACCENT,
  POPUP_COLOR_CARD,
  POPUP_COLOR_EDGE,
  POPUP_COLOR_MUTED,
  POPUP_COLOR_PANEL,
  POPUP_COLOR_TEXT,
  POPUP_COLOR_WELL,
  POPUP_RADIUS,
  RARITY_CHIP_GAP,
  RARITY_CHIP_HEIGHT,
  RARITY_CHIP_LABEL_FONT_SIZE,
  RARITY_CHIP_VALUE_FONT_SIZE,
  RARITY_COLOR_HIGH,
  RARITY_COLOR_LOW,
  RARITY_COLOR_MID,
  RARITY_COLOR_MID_LUCK,
  RARITY_HEADER_HEIGHT,
  RARITY_PADDING,
  RARITY_PANEL_WIDTH,
  RARITY_PARAGRAPH_FONT_SIZE,
  RARITY_PARAGRAPH_GAP,
  RARITY_PARAGRAPH_LINE_HEIGHT,
  RARITY_TITLE_FONT_SIZE
} from '../constants'

/**
 * The color for a rarity multiplier: RARITY_COLOR_LOW (light green) at x1, RARITY_COLOR_MID (blue) at
 * RARITY_COLOR_MID_LUCK, RARITY_COLOR_HIGH (purple) at COW_LUCK_MAX and above, blended linearly in between.
 */
export function rarityColor(luck: number): Color4 {
  if (luck <= RARITY_COLOR_MID_LUCK) {
    const t = (luck - 1) / Math.max(0.001, RARITY_COLOR_MID_LUCK - 1)
    return Color4.lerp(RARITY_COLOR_LOW, RARITY_COLOR_MID, Math.min(1, Math.max(0, t)))
  }
  const t = (luck - RARITY_COLOR_MID_LUCK) / Math.max(0.001, COW_LUCK_MAX - RARITY_COLOR_MID_LUCK)
  return Color4.lerp(RARITY_COLOR_MID, RARITY_COLOR_HIGH, Math.min(1, t))
}

/** "x1.5", "x2": a multiplier without trailing zeros. */
export function formatMultiplier(luck: number): string {
  return `x${Math.round(luck * 100) / 100}`
}

/** Crew size at which the rarity stops growing (COW_LUCK_MAX). */
const MAX_LUCK_PLAYERS = Math.max(1, Math.ceil((COW_LUCK_MAX - 1) / COW_LUCK_PER_EXTRA_PLAYER) + 1)

/** A wrapped, left-aligned paragraph `lines` lines tall. The Explorer does not size wrapped text to fit by itself. */
function Paragraph(props: { key?: string; id: string; value: string; lines: number; color?: Color4 }) {
  return (
    <Text
      key={props.id}
      value={props.value}
      fontSize={RARITY_PARAGRAPH_FONT_SIZE}
      fontColor={props.color ?? POPUP_COLOR_TEXT}
      textAlign="top-left"
      textWrap="wrap"
      uiTransform={{ width: '100%', height: props.lines * RARITY_PARAGRAPH_LINE_HEIGHT, flexShrink: 0 }}
    />
  )
}

/** One crew size's chip: its multiplier over "N players", lit when it is the crew's size now. */
function CrewChip(props: { key?: string; players: number; current: boolean }) {
  const luck = cowLuck(props.players)
  const top = props.players === MAX_LUCK_PLAYERS
  const label = `${props.players}${top ? '+' : ''} ${props.players === 1 ? 'player' : 'players'}`
  return (
    <UiEntity
      key={`rarity_chip_${props.players}`}
      uiTransform={{
        height: RARITY_CHIP_HEIGHT,
        flexGrow: 1,
        flexBasis: 0,
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: POPUP_RADIUS - 4,
        borderWidth: 2,
        borderColor: props.current ? POPUP_COLOR_ACCENT : POPUP_COLOR_EDGE
      }}
      uiBackground={{ color: props.current ? POPUP_COLOR_CARD : POPUP_COLOR_WELL }}
    >
      <CenteredText
        key={`rarity_chip_${props.players}_value`}
        value={formatMultiplier(luck)}
        fontSize={RARITY_CHIP_VALUE_FONT_SIZE}
        fontColor={rarityColor(luck)}
      />
      <CenteredText
        key={`rarity_chip_${props.players}_label`}
        value={label}
        fontSize={RARITY_CHIP_LABEL_FONT_SIZE}
        fontColor={props.current ? POPUP_COLOR_ACCENT : POPUP_COLOR_MUTED}
      />
    </UiEntity>
  )
}

// MARK: RarityLayer
/**
 * Rarity popup in the popup palette, centered over the dimmed popup backdrop (`popupBackdropLayer`; clicking it closes
 * this), opened from the top-right rarity button. Shows the crew rarity boost (`cowLuck`, abduction/constants.ts) in
 * one line, that friends raise it, and a chip per crew size from 1 up to the size at COW_LUCK_MAX, the crew's size
 * now lit.
 */
class RarityLayer extends Layer {
  constructor() {
    super({
      id: 'rarity',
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
    popupBackdropLayer.open('rarity', () => this.close())
    this.show()
  }

  close(): void {
    if (!this.isOpen) return
    playSfx('uiWhooshOut')
    popupBackdropLayer.close('rarity')
    this.hide()
  }

  protected body() {
    const players = crewPlayerCount()
    const shownPlayers = Math.min(Math.max(1, players), MAX_LUCK_PLAYERS)
    const chips = Array.from({ length: MAX_LUCK_PLAYERS }, (_, i) => i + 1)
    return (
      <Column
        key="rarity_window"
        width={RARITY_PANEL_WIDTH}
        height="auto"
        spacing={RARITY_PARAGRAPH_GAP}
        padding={RARITY_PADDING}
        alignItems="stretch"
        pointerFilter="block"
      >
        <Background
          key="rarity_chrome"
          backgroundColor={POPUP_COLOR_PANEL}
          borderColor={POPUP_COLOR_EDGE}
          borderRadius={POPUP_RADIUS}
          borderWidth={2}
        />
        <Row
          key="rarity_header"
          height={RARITY_HEADER_HEIGHT}
          spacing={0}
          justifyContent="space-between"
          alignItems="center"
          uiTransform={{ flexShrink: 0 }}
        >
          <Text
            key="rarity_title"
            value={`Rarity ${formatMultiplier(cowLuck(players))}`}
            fontSize={RARITY_TITLE_FONT_SIZE}
            fontColor={rarityColor(cowLuck(players))}
            uiTransform={{ width: 'auto', flexGrow: 1, flexShrink: 1, alignSelf: 'center' }}
          />
          <CloseButton id="rarity_close" onClose={() => this.close()} />
        </Row>
        {/* Two lines tall, so a blank line sits between it and the chips. */}
        <Paragraph id="rarity_friends" lines={2} value="Bring friends to find rarer cows (More samples!)" />
        <Row key="rarity_chips" height={RARITY_CHIP_HEIGHT} spacing={RARITY_CHIP_GAP} uiTransform={{ flexShrink: 0 }}>
          {chips.map((n) => (
            <CrewChip key={`rarity_chip_${n}`} players={n} current={n === shownPlayers} />
          ))}
        </Row>
      </Column>
    )
  }
}

export const rarityLayer = new RarityLayer()
