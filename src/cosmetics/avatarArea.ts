/**
 * Client-only box around the ship that hides the native nametag of avatars inside it
 * while the `lmaoMode` setting is on, so the custom nameplate (`nameplate.ts`) can sit
 * above the alien head. Off, the box has no modifier area and the native nametags
 * show. Passports open as usual. The box is a child of the ship, so it tilts with the deck.
 */
import { AvatarModifierArea, AvatarModifierType, engine, Entity, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'
import { getSettings, onSettingsChanged } from '../settings'
import {
  AVATAR_AREA_CENTER_Y,
  AVATAR_AREA_HEIGHT_METERS,
  AVATAR_AREA_WIDTH_METERS,
  NAMEPLATES_DISABLED,
  SCENE_WIDE_AREA_CENTER,
  SCENE_WIDE_AREA_SIZE
} from './constants'

const AREA_SIZE = Vector3.create(AVATAR_AREA_WIDTH_METERS, AVATAR_AREA_HEIGHT_METERS, AVATAR_AREA_WIDTH_METERS)

function applyModifiers(avatarArea: Entity, lmaoMode: boolean): void {
  if (!lmaoMode) {
    AvatarModifierArea.deleteFrom(avatarArea)
    return
  }
  AvatarModifierArea.createOrReplace(avatarArea, {
    area: AREA_SIZE,
    modifiers: [AvatarModifierType.AMT_HIDE_NAMETAGS],
    excludeIds: []
  })
}

export function setupAvatarArea(): void {
  if (NAMEPLATES_DISABLED) {
    const sceneArea = engine.addEntity()
    Transform.create(sceneArea, { position: SCENE_WIDE_AREA_CENTER, scale: SCENE_WIDE_AREA_SIZE })
    AvatarModifierArea.create(sceneArea, {
      area: SCENE_WIDE_AREA_SIZE,
      modifiers: [AvatarModifierType.AMT_HIDE_NAMETAGS],
      excludeIds: []
    })
    return
  }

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
