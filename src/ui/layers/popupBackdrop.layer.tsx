import ReactEcs from '@dcl/sdk/react-ecs'
import { Backdrop, Layer, ZoneType } from '@stom66/dcl-ui-component-kit'
import { POPUP_BACKDROP_FADE_SECONDS, POPUP_BACKDROP_OPACITY } from '../constants'

// MARK: PopupBackdropLayer
/**
 * The dimmed backdrop behind the popups (cow window, settings, tutorial), on its own full-screen layer under
 * them. It is separate from the popups so it stays put while they slide in and out (inside a popup's layer it
 * slid with the panel and left a gap at the bottom), and it fades instead.
 *
 * Each popup calls `open(owner, onClick)` when it opens and `close(owner)` when it closes. The backdrop shows
 * while any owner holds it; a click on it calls the click handler of the most recent owner (closing that popup),
 * or does nothing for an owner without one (the tutorial). `tick` runs the fade from `behaviors.ts`.
 */
class PopupBackdropLayer extends Layer {
  /** Owners holding the backdrop, oldest first, with what a click on it does for each. */
  private owners = new Map<string, (() => void) | undefined>()
  /** Current opacity; eases toward POPUP_BACKDROP_OPACITY while held and toward 0 after. */
  private opacity = 0

  constructor() {
    super({
      id: 'popupBackdrop',
      zone: ZoneType.FullScreen,
      canBeHidden: true,
      startHidden: true,
      zIndex: 9
    })
  }

  /** Holds the backdrop for `owner`. A click on it calls `onClick` while `owner` is the most recent holder. */
  open(owner: string, onClick?: () => void): void {
    this.owners.delete(owner)
    this.owners.set(owner, onClick)
    // Instant: the layer itself never slides; the fade is the opacity.
    if (this.visibility.isHidden) this.show(0)
  }

  /** Releases `owner`'s hold. The backdrop fades out once nothing holds it. */
  close(owner: string): void {
    this.owners.delete(owner)
  }

  /** Eases the opacity toward its target, and hides the layer once it has faded out. Called once per frame. */
  tick(dt: number): void {
    const target = this.owners.size > 0 ? POPUP_BACKDROP_OPACITY : 0
    const step = (POPUP_BACKDROP_OPACITY / Math.max(0.01, POPUP_BACKDROP_FADE_SECONDS)) * dt
    this.opacity = this.opacity < target ? Math.min(target, this.opacity + step) : Math.max(target, this.opacity - step)
    if (this.opacity === 0 && this.owners.size === 0 && !this.visibility.isHidden) this.hide(0)
  }

  protected body() {
    let onClick: (() => void) | undefined
    for (const handler of this.owners.values()) onClick = handler
    return (
      <Backdrop
        key="popup_backdrop"
        opacity={this.opacity}
        onClick={() => {
          onClick?.()
        }}
      />
    )
  }
}

export const popupBackdropLayer = new PopupBackdropLayer()
