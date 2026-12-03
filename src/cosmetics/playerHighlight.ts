/**
 * Glowing ring on the deck under the local player, so you can find yourself in a crowd.
 * Only this client's own player gets one, and nobody else sees it.
 *
 * The ring is a child of the ship, not of the avatar: each frame the player's position is
 * turned into ship space and the ring is placed on the deck below it. So it lies flat on
 * the deck however the ship tilts, and stays on the deck like a shadow when the player jumps.
 */
import {
  engine,
  Entity,
  Material,
  MaterialTransparencyMode,
  MeshRenderer,
  Transform,
  VisibilityComponent
} from '@dcl/sdk/ecs'
import { Color3, Quaternion, Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'
import { findNamed } from '../abduction/sceneLookup'
import { unrotate } from '../sphere/geometry'
import {
  PLAYER_HIGHLIGHT_COLOR,
  PLAYER_HIGHLIGHT_DECK_Y,
  PLAYER_HIGHLIGHT_DIAMETER_METERS,
  PLAYER_HIGHLIGHT_EMISSIVE_INTENSITY,
  PLAYER_HIGHLIGHT_MAX_LOCAL_Y,
  PLAYER_HIGHLIGHT_MIN_LOCAL_Y,
  PLAYER_HIGHLIGHT_TEXTURE
} from './constants'

let ring: Entity | null = null

function createRing(ship: Entity): Entity {
  const entity = engine.addEntity()
  Transform.create(entity, {
    parent: ship,
    position: Vector3.create(0, PLAYER_HIGHLIGHT_DECK_Y, 0),
    // Planes stand on XY; lay it flat on the deck.
    rotation: Quaternion.fromEulerDegrees(90, 0, 0),
    scale: Vector3.create(PLAYER_HIGHLIGHT_DIAMETER_METERS, PLAYER_HIGHLIGHT_DIAMETER_METERS, 1)
  })
  MeshRenderer.setPlane(entity)
  const texture = Material.Texture.Common({ src: PLAYER_HIGHLIGHT_TEXTURE })
  Material.setPbrMaterial(entity, {
    texture,
    albedoColor: PLAYER_HIGHLIGHT_COLOR,
    emissiveTexture: texture,
    emissiveColor: Color3.create(PLAYER_HIGHLIGHT_COLOR.r, PLAYER_HIGHLIGHT_COLOR.g, PLAYER_HIGHLIGHT_COLOR.b),
    emissiveIntensity: PLAYER_HIGHLIGHT_EMISSIVE_INTENSITY,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    castShadows: false
  })
  VisibilityComponent.create(entity, { visible: false })
  return entity
}

function PlayerHighlightSystem(): void {
  const ship = findNamed(EntityNames.Ship)
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (ship === null || player === null) return
  if (ring === null) ring = createRing(ship)

  const shipTransform = Transform.get(ship)
  const local = unrotate(shipTransform.rotation, Vector3.subtract(player.position, shipTransform.position))
  const onShip = local.y >= PLAYER_HIGHLIGHT_MIN_LOCAL_Y && local.y <= PLAYER_HIGHLIGHT_MAX_LOCAL_Y
  if (VisibilityComponent.get(ring).visible !== onShip) VisibilityComponent.getMutable(ring).visible = onShip
  if (!onShip) return

  const position = Transform.get(ring).position
  if (position.x === local.x && position.z === local.z) return
  Transform.getMutable(ring).position = Vector3.create(local.x, PLAYER_HIGHLIGHT_DECK_Y, local.z)
}

/** Client only. */
export function setupPlayerHighlight(): void {
  if (ring !== null) engine.removeEntity(ring)
  ring = null
  engine.removeSystem(PlayerHighlightSystem)
  engine.addSystem(PlayerHighlightSystem)
}
