/**
 * The sky. Pins the time of day at startup: the mobile client ignores `skyboxConfig.fixedTime` in
 * scene.json, so the scene sets `SkyboxTime` on the root entity itself; this also overrides
 * scene.json on desktop. Then hides the Explorer's sky behind a fake one: an emissive sky-blue box
 * (`Skybox.glb`, from `blender/scripts/skybox.py`, faces turned inward) filling the scene's bounds,
 * with no shadows and no colliders.
 */
import { engine, GltfContainer, GltfNodeModifiers, SkyboxTime, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import {
  SCENE_HEIGHT_LIMIT_METERS,
  SCENE_SIZE_METERS,
  SCENE_TIME_OF_DAY_SECONDS,
  SKYBOX_INSET_METERS,
  SKYBOX_MODEL
} from './constants'

export function setupSkyboxTime(): void {
  SkyboxTime.createOrReplace(engine.RootEntity, { fixedTime: SCENE_TIME_OF_DAY_SECONDS })
}

/** Spawns the fake sky box. The model is a unit cube centered on its origin. */
export function setupSkybox(): void {
  const width = SCENE_SIZE_METERS - 2 * SKYBOX_INSET_METERS
  const height = SCENE_HEIGHT_LIMIT_METERS - 2 * SKYBOX_INSET_METERS
  const entity = engine.addEntity()
  Transform.create(entity, {
    position: Vector3.create(SCENE_SIZE_METERS / 2, SCENE_HEIGHT_LIMIT_METERS / 2, SCENE_SIZE_METERS / 2),
    scale: Vector3.create(width, height, width)
  })
  GltfContainer.create(entity, {
    src: SKYBOX_MODEL,
    visibleMeshesCollisionMask: 0,
    invisibleMeshesCollisionMask: 0
  })
  GltfNodeModifiers.create(entity, { modifiers: [{ path: '', castShadows: false }] })
}
