/**
 * Client-only box around the ship that changes how avatars inside it behave.
 * Clicking a player does not open their passport. With the `lmaoMode` setting on,
 * the native nametag is also hidden so the custom nameplate (`nameplate.ts`) can sit
 * above the alien head; off, the native nametags show. The box is a child of the
 * ship, so it tilts with the deck.
 */
import { AvatarModifierArea, AvatarModifierType, engine, Entity, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'
import { getSettings, onSettingsChanged } from '../settings'
import { AVATAR_AREA_CENTER_Y, AVATAR_AREA_HEIGHT_METERS, AVATAR_AREA_WIDTH_METERS } from './constants'

const AREA_SIZE = Vector3.create(AVATAR_AREA_WIDTH_METERS, AVATAR_AREA_HEIGHT_METERS, AVATAR_AREA_WIDTH_METERS)

function applyModifiers(avatarArea: Entity, lmaoMode: boolean): void {
  const modifiers = [AvatarModifierType.AMT_DISABLE_PASSPORTS]
  if (lmaoMode) modifiers.push(AvatarModifierType.AMT_HIDE_NAMETAGS)
  AvatarModifierArea.createOrReplace(avatarArea, { area: AREA_SIZE, modifiers, excludeIds: [] })
}

export function setupAvatarArea(): void {
  const ship = engine.getEntityOrNullByName(EntityNames.Ship)
  if (ship === null) {
    console.error('[cosmetics] entity Ship missing from main.composite')
    return
  }

  const avatarArea = engine.addEntity()
  Transform.create(avatarArea, {
    parent: ship,
    position: Vector3.create(0, AVATAR_AREA_CENTER_Y, 0),
    scale: AREA_SIZE
  })
  let lmaoMode = getSettings().lmaoMode
  applyModifiers(avatarArea, lmaoMode)
  onSettingsChanged((settings) => {
    if (settings.lmaoMode === lmaoMode) return
    lmaoMode = settings.lmaoMode
    applyModifiers(avatarArea, lmaoMode)
  })
}
