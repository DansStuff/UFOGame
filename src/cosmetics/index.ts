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
import { nameplate } from './nameplate'
import { registerPlayerCosmetic, setupPlayerAttachments } from './playerAttachments'
import { setupPlayerHighlight } from './playerHighlight'

export function setupCosmetics(): void {
  if (isServer()) return

  setupAvatarArea()
  registerPlayerCosmetic(alienHead)
  registerPlayerCosmetic(nameplate)
  setupPlayerAttachments()
  setupPlayerHighlight()
}
