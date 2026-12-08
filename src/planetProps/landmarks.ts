/**
 * Where the `fixed` planet props (the landmark signs) sit, and the zones kept clear around them.
 * Server-side. Everything is measured from the ship spawn point (`ship/spawn.ts`), so every caller
 * gets the same spots however far the planet has spun.
 * Lives apart from `index.ts` so `abduction/` can read it without importing the whole props module.
 */
import { Vector3 } from '@dcl/sdk/math'
import { shipSpawnDirection } from '../ship/spawn'
import { clearArea, directionAtAngleAndBearing, tangentToward, type ClearArea } from '../sphere/geometry'
import { PLANET_PROPS, type PlanetPropKind } from './constants'

const FIXED_KINDS = (Object.keys(PLANET_PROPS) as PlanetPropKind[]).filter((kind) => PLANET_PROPS[kind].fixed)

export type Landmark = {
  kind: PlanetPropKind
  direction: Vector3
  /** Planet-local direction along the surface the model's front points. Null for no set facing. */
  facing: Vector3 | null
}

/** Every `fixed` prop with its planet-local direction and facing, in `PLANET_PROPS` order. */
export function landmarks(): Landmark[] {
  const spawn = shipSpawnDirection()
  const out: Landmark[] = []
  for (const kind of FIXED_KINDS) {
    const placement = PLANET_PROPS[kind].fixed
    if (!placement) continue
    const direction = directionAtAngleAndBearing(spawn, placement.fromSpawnDegrees, placement.bearingDegrees)
    const facing = placement.faceSpawn ? tangentToward(direction, spawn) : null
    out.push({ kind, direction, facing })
  }
  return out
}

/**
 * Each landmark's danger zone (`zoneRadiusDegrees`) widened by `marginDegrees`. A new cow never spawns in one, with
 * the lift angle as the margin, so the ship can always pick it up from outside the zone.
 */
export function landmarkZones(marginDegrees = 0): ClearArea[] {
  return landmarks().map(({ kind, direction }) =>
    clearArea(direction, PLANET_PROPS[kind].zoneRadiusDegrees + marginDegrees)
  )
}
