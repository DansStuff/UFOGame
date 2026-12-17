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
  POPUP_COLOR_GOLD,
  POPUP_COLOR_MUTED,
  POPUP_COLOR_PANEL,
  POPUP_COLOR_TEXT,
  POPUP_COLOR_WELL,
  POPUP_RADIUS,
  RARITY_CHIP_GAP,
  RARITY_CHIP_HEIGHT,
  RARITY_CHIP_LABEL_FONT_SIZE,
  RARITY_CHIP_VALUE_FONT_SIZE,
  RARITY_HEADER_HEIGHT,
  RARITY_PADDING,
  RARITY_PANEL_WIDTH,
  RARITY_PARAGRAPH_FONT_SIZE,
  RARITY_PARAGRAPH_GAP,
  RARITY_PARAGRAPH_LINE_HEIGHT,
  RARITY_TITLE_FONT_SIZE
} from '../constants'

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
        fontColor={luck > 1 ? POPUP_COLOR_GOLD : POPUP_COLOR_TEXT}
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
 * this), opened from the top-right rarity button. Explains the crew rarity boost (`cowLuck`, abduction/constants.ts):
 * how it tilts every new cow's kind and golden rolls, and that friends raise it, with a chip per crew size from 1 up
 * to the size at COW_LUCK_MAX, the crew's size now lit.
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
            fontColor={cowLuck(players) > 1 ? POPUP_COLOR_GOLD : POPUP_COLOR_TEXT}
            uiTransform={{ width: 'auto', flexGrow: 1, flexShrink: 1, alignSelf: 'center' }}
          />
          <CloseButton id="rarity_close" onClose={() => this.close()} />
        </Row>
        <Paragraph
          id="rarity_what"
          lines={2}
          value="Every new cow rolls for what kind it is and whether it is golden. Rarity is your crew's luck on those rolls."
        />
        <Paragraph
          id="rarity_how"
          lines={2}
          value="At x2 it is like rolling twice and keeping the rarer cow, so rare kinds and golden cows turn up more often."
        />
        <Paragraph
          id="rarity_friends"
          lines={2}
          color={POPUP_COLOR_ACCENT}
          value={`Bring friends! Each extra player in the crew adds ${formatMultiplier(COW_LUCK_PER_EXTRA_PLAYER).slice(1)}, up to ${formatMultiplier(COW_LUCK_MAX)} with ${MAX_LUCK_PLAYERS} players.`}
        />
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
