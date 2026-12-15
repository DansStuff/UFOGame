/** Seconds since midnight: 13:00. */
export const SCENE_TIME_OF_DAY_SECONDS = 13 * 60 * 60

/** Width of the scene in X and Z: 15 x 15 parcels of 16 m. */
export const SCENE_SIZE_METERS = 15 * 16
/** Scene height limit, 20 * log2(parcels + 1) for 225 parcels, rounded down. */
export const SCENE_HEIGHT_LIMIT_METERS = 156
/**
 * The fake sky, built at full size by `blender/scripts/skybox.py`: these bounds less its 0.5 m inset on every side,
 * since the Explorer hides a model that crosses the scene's edge. Re-run the script if the bounds change.
 */
export const SKYBOX_MODEL = 'assets/scene/Models/Skybox.glb'
