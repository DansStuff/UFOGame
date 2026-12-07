/**
 * Pieces shared by the popups (cow window, settings, tutorial), in the POPUP_COLOR_* palette.
 */
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Icon, Text, atlasIconsFontAwesome } from '@stom66/dcl-ui-component-kit'
import { playSfx } from '../../sfx'
import {
  POPUP_CLOSE_ICON_SIZE,
  POPUP_CLOSE_SIZE,
  POPUP_COLOR_CLOSE_HOVER,
  POPUP_COLOR_EDGE,
  POPUP_COLOR_PANEL,
  POPUP_COLOR_TEXT
} from '../constants'

/**
 * Text sized to its words and centered in its column. The kit's Text fills its parent's width, and the
 * Explorer then draws `middle-center` text from the left, so centered text must not fill.
 */
export function CenteredText(props: { key?: string; value: string; fontSize: number; fontColor: Color4 }) {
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

const closeHovered = new Map<string, boolean>()

/**
 * Round close button: an ✕ from the kit's icon atlas (its Font Awesome font glyphs drew as empty squares in
 * the Explorer), magenta on hover. Plays the click and calls `onClose`. Position it with `uiTransform`.
 */
export function CloseButton(props: {
  key?: string
  id: string
  onClose: () => void
  uiTransform?: Parameters<typeof UiEntity>[0]['uiTransform']
}) {
  const hovered = closeHovered.get(props.id) === true
  const close = () => {
    playSfx('uiClick')
    props.onClose()
  }
  return (
    <UiEntity
      key={props.id}
      uiTransform={{
        width: POPUP_CLOSE_SIZE,
        height: POPUP_CLOSE_SIZE,
        borderRadius: POPUP_CLOSE_SIZE / 2,
        borderWidth: 2,
        borderColor: hovered ? POPUP_COLOR_CLOSE_HOVER : POPUP_COLOR_EDGE,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        pointerFilter: 'block',
        ...props.uiTransform
      }}
      uiBackground={{ color: hovered ? POPUP_COLOR_CLOSE_HOVER : POPUP_COLOR_PANEL }}
      onMouseEnter={() => {
        closeHovered.set(props.id, true)
      }}
      onMouseLeave={() => {
        closeHovered.set(props.id, false)
      }}
      onMouseDown={() => {
        if (isMobile()) close()
      }}
      onMouseUp={() => {
        if (!isMobile()) close()
      }}
    >
      <Icon
        key={`${props.id}_icon`}
        src={atlasIconsFontAwesome.source}
        uvs={atlasIconsFontAwesome.uv.xmark}
        width={POPUP_CLOSE_ICON_SIZE}
        height={POPUP_CLOSE_ICON_SIZE}
        iconColor={POPUP_COLOR_TEXT}
      />
    </UiEntity>
  )
}
