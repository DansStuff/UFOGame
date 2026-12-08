/**
 * Pins the time of day at startup. The mobile client ignores `skyboxConfig.fixedTime` in scene.json,
 * so the scene sets `SkyboxTime` on the root entity itself; this also overrides scene.json on desktop.
 */
import { engine, SkyboxTime } from '@dcl/sdk/ecs'

/** Seconds since midnight: 13:00. */
export const SCENE_TIME_OF_DAY_SECONDS = 13 * 60 * 60

export function setupSkyboxTime(): void {
  SkyboxTime.createOrReplace(engine.RootEntity, { fixedTime: SCENE_TIME_OF_DAY_SECONDS })
}
