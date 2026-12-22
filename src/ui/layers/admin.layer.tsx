import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import {
  Background,
  ButtonText,
  Column,
  Icon,
  Layer,
  Row,
  Text,
  Toggle,
  ZoneType,
  atlasIconsFontAwesome,
  getTheme
} from '@stom66/dcl-ui-component-kit'
import { getExtraPlayers, isForceGolden, isLocalPlayerAdmin } from '../../admin'
import { ADMIN_MAX_EXTRA_PLAYERS } from '../../admin/constants'
import { requestAdminExtraPlayers, requestAdminForceGolden } from '../../networking/client'
import { playSfx } from '../../sfx'
import { rewardSentLayer } from './rewardSent.layer'
import {
  ADMIN_PANEL_PADDING,
  ADMIN_PANEL_WIDTH,
  ADMIN_ROW_FONT_SIZE,
  ADMIN_ROW_HEIGHT,
  ADMIN_STEP_BUTTON_SIZE,
  ADMIN_STEP_ICON_SIZE,
  ADMIN_TITLE_FONT_SIZE,
  ADMIN_TOGGLE_HEIGHT
} from '../constants'

/** One labelled switch. Shows the server's value, so it flips only once the server has accepted the request. */
function AdminToggleRow(props: {
  key?: string
  id: string
  label: string
  value: boolean
  onChange: (value: boolean) => void
}) {
  const theme = getTheme()
  return (
    <Row key={`${props.id}_row`} height={ADMIN_ROW_HEIGHT} spacing={8} justifyContent="space-between" alignItems="center">
      <Text
        key={`${props.id}_label`}
        value={props.label}
        fontSize={ADMIN_ROW_FONT_SIZE}
        fontColor={theme.colors.light}
        textAlign="middle-left"
        // Kit Text defaults to width 100% and flexShrink 0, which pushes the toggle out past the row's end.
        uiTransform={{ width: 'auto', flexGrow: 1, flexShrink: 1, alignSelf: 'center' }}
      />
      <Toggle
        key={`${props.id}_toggle`}
        id={props.id}
        value={props.value}
        height={ADMIN_TOGGLE_HEIGHT}
        backgroundColor={props.value ? theme.colors.secondary : theme.colors.dark}
        onChange={(value) => {
          playSfx('uiClick')
          props.onChange(value)
        }}
      />
    </Row>
  )
}

/** A small square button with an atlas icon, for the stepper row. */
function AdminStepButton(props: { key?: string; id: string; uvs: number[]; onClick: () => void }) {
  const theme = getTheme()
  return (
    <ButtonText
      id={props.id}
      textLabel=""
      height={ADMIN_STEP_BUTTON_SIZE}
      aspectRatio={1}
      borderColor={theme.colors.secondary}
      callback={() => {
        playSfx('uiClick')
        props.onClick()
      }}
    >
      <Icon
        key={`${props.id}_icon`}
        src={atlasIconsFontAwesome.source}
        uvs={props.uvs}
        width={ADMIN_STEP_ICON_SIZE}
        height={ADMIN_STEP_ICON_SIZE}
        iconColor={theme.colors.light}
        pointerFilter="none"
      />
    </ButtonText>
  )
}

/**
 * A labelled count with minus and plus buttons. Shows the server's value, so it changes only once the server has
 * accepted the request; `onChange` gets the wanted count, already kept within 0..`max`.
 */
function AdminStepperRow(props: {
  key?: string
  id: string
  label: string
  value: number
  max: number
  onChange: (value: number) => void
}) {
  const theme = getTheme()
  const step = (by: number) => {
    const next = Math.max(0, Math.min(props.max, props.value + by))
    if (next !== props.value) props.onChange(next)
  }
  return (
    <Row key={`${props.id}_row`} height={ADMIN_ROW_HEIGHT} spacing={8} justifyContent="space-between" alignItems="center">
      <Text
        key={`${props.id}_label`}
        value={props.label}
        fontSize={ADMIN_ROW_FONT_SIZE}
        fontColor={theme.colors.light}
        textAlign="middle-left"
        uiTransform={{ width: 'auto', flexGrow: 1, flexShrink: 1, alignSelf: 'center' }}
      />
      <AdminStepButton key={`${props.id}_minus`} id={`${props.id}_minus`} uvs={atlasIconsFontAwesome.uv.minus} onClick={() => step(-1)} />
      <Text
        key={`${props.id}_value`}
        value={`${props.value}`}
        fontSize={ADMIN_ROW_FONT_SIZE}
        fontColor={theme.colors.light}
        textAlign="middle-center"
        uiTransform={{ width: 28, flexShrink: 0, alignSelf: 'center' }}
      />
      <AdminStepButton key={`${props.id}_plus`} id={`${props.id}_plus`} uvs={atlasIconsFontAwesome.uv.plus} onClick={() => step(1)} />
    </Row>
  )
}

/** A labelled row with one button. Runs on this client only; it asks nothing of the server. */
function AdminButtonRow(props: { key?: string; id: string; label: string; button: string; onClick: () => void }) {
  const theme = getTheme()
  return (
    <Row key={`${props.id}_row`} height={ADMIN_ROW_HEIGHT} spacing={8} justifyContent="space-between" alignItems="center">
      <Text
        key={`${props.id}_label`}
        value={props.label}
        fontSize={ADMIN_ROW_FONT_SIZE}
        fontColor={theme.colors.light}
        textAlign="middle-left"
        uiTransform={{ width: 'auto', flexGrow: 1, flexShrink: 1, alignSelf: 'center' }}
      />
      <ButtonText
        key={`${props.id}_button`}
        id={props.id}
        textLabel={props.button}
        height={ADMIN_STEP_BUTTON_SIZE}
        fontSize={ADMIN_ROW_FONT_SIZE}
        borderColor={theme.colors.secondary}
        callback={() => {
          playSfx('uiClick')
          props.onClick()
        }}
      />
    </Row>
  )
}

// MARK: AdminLayer
/**
 * A small admin panel on the right edge, drawn only for ADMIN_ADDRESSES wallets (`isLocalPlayerAdmin`). Hiding it
 * is cosmetic: the server checks the sender of every admin request itself (src/admin/).
 */
class AdminLayer extends Layer {
  constructor() {
    super({ id: 'admin', zone: ZoneType.Right, zIndex: 4 })
  }

  protected body() {
    if (!isLocalPlayerAdmin()) return <UiEntity key="admin_none" />
    const theme = getTheme()
    return (
      <Column
        key="admin_panel"
        width={ADMIN_PANEL_WIDTH}
        height="auto"
        spacing={0}
        padding={ADMIN_PANEL_PADDING}
        alignItems="flex-start"
        pointerFilter="block"
      >
        <Background
          key="admin_chrome"
          backgroundColor={Color4.create(theme.colors.body.r, theme.colors.body.g, theme.colors.body.b, 0.85)}
          borderColor={theme.colors.secondary}
          borderRadius={theme.border.radiusSmall}
        />
        <Text
          key="admin_title"
          value="Admin"
          fontSize={ADMIN_TITLE_FONT_SIZE}
          fontColor={theme.colors.secondary}
          textAlign="middle-left"
        />
        <AdminToggleRow
          key="admin_force_golden"
          id="admin_force_golden"
          label="Force golden cows"
          value={isForceGolden()}
          onChange={requestAdminForceGolden}
        />
        <AdminStepperRow
          key="admin_extra_players"
          id="admin_extra_players"
          label="Extra players"
          value={getExtraPlayers()}
          max={ADMIN_MAX_EXTRA_PLAYERS}
          onChange={requestAdminExtraPlayers}
        />
        <AdminButtonRow
          key="admin_reward_popup"
          id="admin_reward_popup"
          label="Reward popup"
          button="Show"
          onClick={() => rewardSentLayer.open()}
        />
      </Column>
    )
  }
}

export const adminLayer = new AdminLayer()
