/**
 * Client-only guide beam back to the safe zone. While the cow can be probed (aboard and above the deck), a player
 * standing on the deck outside the safe zone sees a strip of chevrons from their waist to the nearest point on the
 * zone's edge, where stepping in starts the probe minigame. Hidden once they are in the minigame, off the ship, or
 * during the crash cutscene.
 *
 * Ported from GiantMonsterGame's ring guide: a 1 x 1 plane stretched every frame between two points. Here it is a
 * child of the ship and posed in ship space, so its far end stays on the deck however the ship tilts.
 */
import {
  engine,
  Entity,
  Material,
  MaterialTransparencyMode,
  MeshRenderer,
  TextureWrapMode,
  Transform,
  VisibilityComponent
} from '@dcl/sdk/ecs'
import { Quaternion, Vector2, Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'
import { getCowAboard } from '../abduction/cowAboard'
import { guidePulseIntensity } from '../abduction/guidePulse'
import { findNamed } from '../abduction/sceneLookup'
import { isCutscenePlaying } from '../crash/cutsceneState'
import { isInProbeMinigame } from './index'
import { SHIP_TILT_SAFE_RADIUS } from '../ship/constants'
import { unrotate } from '../sphere/geometry'
import {
  GUIDE_BEAM_EMISSIVE_COLOR,
  GUIDE_BEAM_MAX_LOCAL_Y,
  GUIDE_BEAM_MIN_LOCAL_Y,
  GUIDE_BEAM_TARGET_HEIGHT,
  GUIDE_BEAM_TEXTURE,
  GUIDE_BEAM_TILE_LENGTH,
  GUIDE_BEAM_WAIST_HEIGHT,
  GUIDE_BEAM_WIDTH
} from './constants'

let beam: Entity | null = null
/** Times the texture currently repeats along the beam, or 0 before its material is set. */
let repeats = 0
/** Emissive intensity of the beam's current material. */
let intensity = 0

function createBeam(ship: Entity): Entity {
  const entity = engine.addEntity()
  Transform.create(entity, { parent: ship, scale: Vector3.create(GUIDE_BEAM_WIDTH, 1, 1) })
  MeshRenderer.setPlane(entity)
  VisibilityComponent.create(entity, { visible: false })
  repeats = 0
  return entity
}

/**
 * Tiles the texture `count` times along the beam (the plane's UVs run 0 to 1 whatever its length, so the tiling is
 * what keeps the chevrons their size) and glows at the guide pulse. Rewrites the material, so only when the count or
 * the rounded pulse changes.
 */
function setMaterial(entity: Entity, count: number, glow: number): void {
  if (count === repeats && glow === intensity) return
  repeats = count
  intensity = glow
  Material.setPbrMaterial(entity, {
    albedoColor: { r: 1, g: 1, b: 1, a: 1 },
    texture: Material.Texture.Common({
      src: GUIDE_BEAM_TEXTURE,
      wrapMode: TextureWrapMode.TWM_REPEAT,
      tiling: Vector2.create(1, count)
    }),
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_TEST,
    alphaTest: 0.5,
    emissiveColor: GUIDE_BEAM_EMISSIVE_COLOR,
    emissiveIntensity: glow,
    castShadows: false
  })
}

/**
 * Stretches the plane from `from` to `to` (ship space): its local +Y runs along the beam, scaled to its length, and
 * its +Z is the deck's down projected square to the beam, so the plane lies as flat as the beam's slope allows.
 */
function poseBeam(entity: Entity, from: Vector3, to: Vector3): void {
  const offset = Vector3.subtract(to, from)
  const length = Vector3.length(offset)
  const dir = length > 1e-4 ? Vector3.scale(offset, 1 / length) : Vector3.Forward()
  const down = Vector3.Down()
  const z = Vector3.normalize(Vector3.subtract(down, Vector3.scale(dir, Vector3.dot(down, dir))))
  const transform = Transform.getMutable(entity)
  transform.position = Vector3.lerp(from, to, 0.5)
  transform.rotation = Quaternion.lookRotation(z, dir)
  transform.scale = Vector3.create(GUIDE_BEAM_WIDTH, Math.max(length, 0.01), 1)
  setMaterial(entity, Math.max(1, Math.round(length / GUIDE_BEAM_TILE_LENGTH)), guidePulseIntensity())
}

function setVisible(entity: Entity, visible: boolean): void {
  if (VisibilityComponent.get(entity).visible !== visible) VisibilityComponent.getMutable(entity).visible = visible
}

function GuideBeamSystem(): void {
  const ship = findNamed(EntityNames.Ship)
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (ship === null || player === null) return
  if (beam === null) beam = createBeam(ship)

  const cow = getCowAboard()
  const shipTransform = Transform.get(ship)
  // The player's feet in ship space: the ship's origin is the middle of the deck, local Y its up.
  const feet = unrotate(shipTransform.rotation, Vector3.subtract(player.position, shipTransform.position))
  const distance = Math.hypot(feet.x, feet.z)
  const show =
    cow !== null &&
    cow.aboveDeck &&
    !isInProbeMinigame() &&
    !isCutscenePlaying() &&
    feet.y >= GUIDE_BEAM_MIN_LOCAL_Y &&
    feet.y <= GUIDE_BEAM_MAX_LOCAL_Y &&
    distance > SHIP_TILT_SAFE_RADIUS
  setVisible(beam, show)
  if (!show) return

  const from = Vector3.create(feet.x, feet.y + GUIDE_BEAM_WAIST_HEIGHT, feet.z)
  // Nearest point on the safe zone's edge: from the middle straight out towards the player, at its radius.
  const to = Vector3.create(
    (feet.x / distance) * SHIP_TILT_SAFE_RADIUS,
    GUIDE_BEAM_TARGET_HEIGHT,
    (feet.z / distance) * SHIP_TILT_SAFE_RADIUS
  )
  poseBeam(beam, from, to)
}

/** Client only. */
export function setupGuideBeam(): void {
  if (beam !== null) engine.removeEntity(beam)
  beam = null
  repeats = 0
  engine.removeSystem(GuideBeamSystem)
  engine.addSystem(GuideBeamSystem)
}
