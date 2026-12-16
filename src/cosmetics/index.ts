/**
 * Cosmetics worn by every player, and the avatar area that hides the native
 * nametag around the ship while LMAO Mode is on. Each registered cosmetic is attached
 * to all players in the scene by `playerAttachments.ts`; add another by
 * registering another entry. `playerHighlight.ts` adds a ring on the deck under the
 * local player only. Client only: the server has no avatars to dress.
 */
import { isServer } from '@dcl/sdk/network'
import { alienHead } from './alienHead'
import { setupAvatarArea } from './avatarArea'
import { NAMEPLATES_DISABLED } from './constants'
import { nameplate } from './nameplate'
import { registerPlayerCosmetic, setupPlayerAttachments } from './playerAttachments'
import { setupPlayerHighlight } from './playerHighlight'
import { santaHat } from './santaHat'
import { IS_CHRISTMAS } from '../season'

export function setupCosmetics(): void {
  if (isServer()) return

  setupAvatarArea()
  registerPlayerCosmetic(alienHead)
  // At Christmas, a Santa hat on top of the alien head.
  if (IS_CHRISTMAS) registerPlayerCosmetic(santaHat)
  if (!NAMEPLATES_DISABLED) registerPlayerCosmetic(nameplate)
  setupPlayerAttachments()
  setupPlayerHighlight()
}
