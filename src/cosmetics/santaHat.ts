/**
 * The holiday Santa hat worn by every player, on top of the alien head. Source: `blender/scripts/santa_hat.py`.
 * Modelled in the alien head's frame, so it is attached exactly like the head.
 */
import { GltfContainer, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import {
  ALIEN_HEAD_ANCHOR,
  ALIEN_HEAD_OFFSET,
  ALIEN_HEAD_ROTATION,
  ALIEN_HEAD_SCALE,
  SANTA_HAT_MODEL_SRC
} from './constants'
import { PlayerCosmetic } from './playerAttachments'

export const santaHat: PlayerCosmetic = {
  id: 'santaHat',
  anchor: ALIEN_HEAD_ANCHOR,
  offset: ALIEN_HEAD_OFFSET,
  create(entity) {
    const transform = Transform.getMutable(entity)
    transform.scale = Vector3.create(ALIEN_HEAD_SCALE, ALIEN_HEAD_SCALE, ALIEN_HEAD_SCALE)
    transform.rotation = ALIEN_HEAD_ROTATION
    GltfContainer.create(entity, {
      src: SANTA_HAT_MODEL_SRC,
      // Purely visual: never block movement, the camera, or clicks.
      visibleMeshesCollisionMask: 0,
      invisibleMeshesCollisionMask: 0
    })
  }
}
