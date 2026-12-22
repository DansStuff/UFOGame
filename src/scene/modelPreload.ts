/**
 * Client-only. Loads the GLBs the game places at runtime (planet props, cows, deck cargo) up front, like the sound and
 * tutorial-image preloads, so a prop or cow does not pop in a moment after its entity appears.
 * Only models in play this season are listed: out-of-season props and cows never spawn.
 */
import { AssetLoad, engine } from '@dcl/sdk/ecs'
import { COW_TYPES, cowInSeason } from '../abduction/constants'
import { CARGO_MODELS } from '../cargo/constants'
import { LANDMARK_DANGER_RING_MODEL, PLANET_PROPS } from '../planetProps/constants'

/** The client reports preload state into a set capped at 100 entries per entity, so keep each entity under ~50 paths. */
const PATHS_PER_ENTITY = 40

function inPlayModels(): string[] {
  const paths = new Set<string>()
  for (const config of Object.values(PLANET_PROPS)) {
    if (config.count <= 0) continue
    if (config.model) paths.add(config.model)
    if (config.depletedModel) paths.add(config.depletedModel)
    if (config.fixed) paths.add(LANDMARK_DANGER_RING_MODEL)
    if (config.cargo) paths.add(CARGO_MODELS[config.cargo].src)
  }
  for (const cow of COW_TYPES) {
    if (cowInSeason(cow)) paths.add(cow.src)
  }
  return Array.from(paths)
}

export function preloadModels(): void {
  const paths = inPlayModels()
  for (let i = 0; i < paths.length; i += PATHS_PER_ENTITY) {
    AssetLoad.create(engine.addEntity(), { assets: paths.slice(i, i + PATHS_PER_ENTITY) })
  }
}
