import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { resolveThemeFontSrc } from '@stom66/dcl-ui-component-kit'

/** The eight offsets the outline copies are drawn at. */
const OUTLINE_DIRECTIONS = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1]
]

/**
 * Text with an outline, for text drawn straight over the 3D view. UI text has no outline
 * setting, so the outline is eight copies offset `outlinePixels` around the main one.
 * Fills its parent; the text sits in it by `textAlign` (centered by default). Draws in the theme's font for its
 * `font` face (`typography.fontSrc`, see ui/theme), like the kit's own text.
 */
export function OutlinedText(props: {
  key?: string
  id: string
  value: string
  fontSize: number
  color: Color4
  outline: Color4
  outlinePixels: number
  font?: 'serif' | 'sans-serif' | 'monospace'
  textAlign?: 'middle-left' | 'middle-center' | 'middle-right'
}) {
  const layer = (key: string, dx: number, dy: number, color: Color4) => (
    <UiEntity
      key={key}
      uiTransform={{
        positionType: 'absolute',
        position: { left: dx, top: dy },
        width: '100%',
        height: '100%',
        pointerFilter: 'none'
      }}
      uiText={{
        value: props.value,
        fontSize: props.fontSize,
        color,
        textAlign: props.textAlign ?? 'middle-center',
        textWrap: 'nowrap',
        font: props.font ?? 'sans-serif',
        fontSrc: resolveThemeFontSrc(props.font)
      }}
    />
  )
  return (
    <UiEntity key={props.id} uiTransform={{ width: '100%', height: '100%', pointerFilter: 'none' }}>
      {OUTLINE_DIRECTIONS.map(([dx, dy], index) =>
        layer(
          `${props.id}_outline_${index}`,
          dx * props.outlinePixels,
          dy * props.outlinePixels,
          props.outline
        )
      )}
      {layer(`${props.id}_text`, 0, 0, props.color)}
    </UiEntity>
  )
}
