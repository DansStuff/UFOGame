/** Seconds since midnight: 13:00. */
export const SCENE_TIME_OF_DAY_SECONDS = 13 * 60 * 60

/** Width of the scene in X and Z: 15 x 15 parcels of 16 m. */
export const SCENE_SIZE_METERS = 15 * 16
/** Scene height limit, 20 * log2(parcels + 1) for 225 parcels, rounded down. */
export const SCENE_HEIGHT_LIMIT_METERS = 156
/**
 * How far the fake sky stays inside the scene's bounds on every side. The Explorer hides a model
 * whose bounds cross the scene's edge, so the box must not touch it.
 */
export const SKYBOX_INSET_METERS = 0.5
export const SKYBOX_MODEL = 'assets/scene/Models/Skybox.glb'
