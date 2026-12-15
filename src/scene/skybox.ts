/**
 * The sky. Pins the time of day at startup: the mobile client ignores `skyboxConfig.fixedTime` in
 * scene.json, so the scene sets `SkyboxTime` on the root entity itself; this also overrides
 * scene.json on desktop. Then hides the Explorer's sky behind a fake one: an emissive blue box
 * (`Skybox.glb`, from `blender/scripts/skybox.py`, faces turned inward, bottom edges beveled) filling the scene's bounds,
 * with no shadows and no colliders.
 */
import { engine, GltfContainer, GltfNodeModifiers, SkyboxTime, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import {
  SCENE_HEIGHT_LIMIT_METERS,
  SCENE_SIZE_METERS,
  SCENE_TIME_OF_DAY_SECONDS,
  SKYBOX_MODEL
} from './constants'

export function setupSkyboxTime(): void {
  SkyboxTime.createOrReplace(engine.RootEntity, { fixedTime: SCENE_TIME_OF_DAY_SECONDS })
}

/**
 * Spawns the fake sky box. The model is built at full size (the scene's bounds less a small inset, see
 * `blender/scripts/skybox.py`) and centered on its origin, so it goes at the scene's center at scale 1.
 */
export function setupSkybox(): void {
  const entity = engine.addEntity()
  Transform.create(entity, {
    position: Vector3.create(SCENE_SIZE_METERS / 2, SCENE_HEIGHT_LIMIT_METERS / 2, SCENE_SIZE_METERS / 2)
  })
  GltfContainer.create(entity, {
    src: SKYBOX_MODEL,
    visibleMeshesCollisionMask: 0,
    invisibleMeshesCollisionMask: 0
  })
  GltfNodeModifiers.create(entity, { modifiers: [{ path: '', castShadows: false }] })
}
