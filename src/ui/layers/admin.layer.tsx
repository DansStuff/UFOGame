import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Background, Column, Layer, Row, Text, Toggle, ZoneType, getTheme } from '@stom66/dcl-ui-component-kit'
import { isForceGolden, isLocalPlayerAdmin } from '../../admin'
import { requestAdminForceGolden } from '../../networking/client'
import { playSfx } from '../../sfx'
import {
  ADMIN_PANEL_PADDING,
  ADMIN_PANEL_WIDTH,
  ADMIN_ROW_FONT_SIZE,
  ADMIN_ROW_HEIGHT,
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
      </Column>
    )
  }
}

export const adminLayer = new AdminLayer()
