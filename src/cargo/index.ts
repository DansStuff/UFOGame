/**
 * Cargo: items abducted onto the ship deck. Each item weighs on steering like its kind's
 * `weight` in players standing at its spot (see `normalizedShipSpeed` in `ship/motion.ts`).
 *
 * Server: `addCargo` places an item at a random deck spot near the rim. Once its arrival
 * has had time to play it weighs on steering, and any player who walks into it eats it
 * (`CargoPickupServerSystem`). A crash respawn clears the deck (`clearCargo`). The list is synced in `CargoState`.
 * Client: mirrors the synced list as models parented to the ship. Items that arrive
 * after this client's first look ride the beam up and are spat onto the deck
 * (`arrival.ts`). Once an item rests on the deck a tutorial arrow points at it. Eating one
 * bursts particles out of it (`eatBurst.ts`).
 */
import { engine, Entity, GltfContainer, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isServer } from '@dcl/sdk/network'
import { EntityNames } from '../../assets/scene/entity-names'
import { findNamed } from '../abduction/sceneLookup'
import { getGameState, hasBoundGameState } from '../gamestate'
import { playSfx } from '../sfx'
import { shipTiltQuaternion } from '../ship/motion'
import { unrotate } from '../sphere/geometry'
import { createTutorialArrow, removeTutorialArrow } from '../tutorialArrow'
import { CargoArrivalSystem, cancelArrival, isArriving, resetArrivals, startArrival } from './arrival'
import { CargoEatBurstSystem, playEatBurst, resetEatBursts } from './eatBurst'
import {
  CARGO_DECK_MAX_RADIUS,
  CARGO_DECK_MIN_RADIUS,
  CARGO_MIN_SPACING_METERS,
  CARGO_MODELS,
  CARGO_PICKUP_MAX_Y,
  CARGO_PICKUP_MIN_Y,
  CARGO_PLACEMENT_ATTEMPTS,
  type CargoKind
} from './constants'
import {
  clearCargoItems,
  createCargoState,
  getCargoItems,
  getClearedThroughId,
  getLandedCargoItems,
  hasCargoState,
  resetCargoState,
  writeCargoItems,
  type CargoItem
} from './state'
import { recordCornEaten, recordGiftEaten } from '../samples'

export { getCargoItems, type CargoItem } from './state'

// MARK: Server

let nextCargoId = 1

/** Uniform over the deck ring by area, kept apart from the items already there when possible. */
function pickDeckSpot(existing: CargoItem[]): { x: number; z: number } {
  const inner = CARGO_DECK_MIN_RADIUS * CARGO_DECK_MIN_RADIUS
  const outer = CARGO_DECK_MAX_RADIUS * CARGO_DECK_MAX_RADIUS
  let spot = { x: CARGO_DECK_MIN_RADIUS, z: 0 }
  for (let attempt = 0; attempt < CARGO_PLACEMENT_ATTEMPTS; attempt++) {
    const radius = Math.sqrt(inner + Math.random() * (outer - inner))
    const angle = Math.random() * Math.PI * 2
    spot = { x: radius * Math.cos(angle), z: radius * Math.sin(angle) }
    const clear = existing.every((item) => Math.hypot(item.x - spot.x, item.z - spot.z) >= CARGO_MIN_SPACING_METERS)
    if (clear) return spot
  }
  return spot
}

/** Server-only. Puts a new item on the deck and returns it. */
export function addCargo(kind: CargoKind): CargoItem {
  const items = getCargoItems()
  const spot = pickDeckSpot(items)
  const item: CargoItem = {
    id: nextCargoId++,
    kind,
    x: spot.x,
    z: spot.z,
    yaw: Math.random() * 360,
    addedAt: Date.now()
  }
  writeCargoItems([...items, item])
  return item
}

/**
 * Horizontal distance, in ship space, from a deck point to the item's long axis: a segment
 * through its origin along the model's X, turned by the item's yaw.
 */
function distanceToItemAxis(item: CargoItem, x: number, z: number): number {
  const halfLength = CARGO_MODELS[item.kind].pickupHalfLength
  const axis = Vector3.rotate(Vector3.Right(), Quaternion.fromEulerDegrees(0, item.yaw, 0))
  const dx = x - item.x
  const dz = z - item.z
  const along = Math.min(Math.max(dx * axis.x + dz * axis.z, -halfLength), halfLength)
  return Math.hypot(dx - axis.x * along, dz - axis.z * along)
}

/**
 * Server-only. Each player's position in ship space: the offset from the ship's pivot,
 * turned back by the synced tilt, so a tilted deck still measures flat.
 */
function playersInShipSpace(ship: Entity): Array<{ address: string; position: Vector3 }> {
  const state = getGameState()
  const pivot = Transform.get(ship).position
  const tilt = shipTiltQuaternion(state.shipPitch, state.shipRoll)
  const players: Array<{ address: string; position: Vector3 }> = []
  for (const [, identity, transform] of engine.getEntitiesWith(PlayerIdentityData, Transform)) {
    const offset = Vector3.subtract(transform.position, pivot)
    players.push({ address: identity.address, position: unrotate(tilt, offset) })
  }
  return players
}

/** Server-only. A player standing in a landed item's pickup area eats it. */
function CargoPickupServerSystem(): void {
  if (!hasBoundGameState()) return
  const ship = findNamed(EntityNames.Ship)
  if (ship === null) return
  const items = getLandedCargoItems(Date.now())
  if (items.length === 0) return

  const players = playersInShipSpace(ship)
  const eaten = new Set<number>()
  for (const item of items) {
    const radius = CARGO_MODELS[item.kind].pickupRadius
    const eater = players.find(
      ({ position }) =>
        position.y >= CARGO_PICKUP_MIN_Y &&
        position.y <= CARGO_PICKUP_MAX_Y &&
        distanceToItemAxis(item, position.x, position.z) <= radius
    )
    if (eater === undefined) continue
    eaten.add(item.id)
    if (item.kind === 'cornCob') recordCornEaten(eater.address)
    else if (item.kind === 'present') recordGiftEaten(eater.address)
    console.log(`[SERVER] Cargo ${item.id} (${item.kind}) eaten by ${eater.address}`)
  }
  if (eaten.size === 0) return
  writeCargoItems(getCargoItems().filter((item) => !eaten.has(item.id)))
}

/** Server-only. Removes everything on the deck, e.g. when the ship respawns. Nobody eats it. */
export function clearCargo(): void {
  const count = getCargoItems().length
  clearCargoItems()
  if (count > 0) console.log(`[SERVER] Cargo cleared: ${count} item(s) removed from the deck`)
}

// MARK: Client

const shown = new Map<number, Entity>()
/** Kind of each shown item, so its removal sound can play after it leaves the synced list. */
const shownKinds = new Map<number, CargoKind>()
/** Tutorial arrows over items resting on the deck, by item id. */
const arrows = new Map<number, Entity>()
/** False until the first synced list has been mirrored, so items already aboard do not replay their arrival. */
let seededFromSnapshot = false

function showItem(ship: Entity, item: CargoItem, arriving: boolean): Entity {
  const model = CARGO_MODELS[item.kind]
  const entity = engine.addEntity()
  Transform.create(entity, {
    parent: ship,
    position: Vector3.create(item.x, model.restY, item.z),
    rotation: Quaternion.fromEulerDegrees(0, item.yaw, 0),
    scale: Vector3.create(model.scale, model.scale, model.scale)
  })
  // No colliders: players walk into the item to eat it (the server checks the distance).
  GltfContainer.create(entity, {
    src: model.src,
    visibleMeshesCollisionMask: 0,
    invisibleMeshesCollisionMask: 0
  })
  if (arriving) startArrival(entity, ship, item)
  return entity
}

/** Points a tutorial arrow down at the item. Arrows are children of the ship, so the cob's scale and yaw do not touch them. */
function showArrow(ship: Entity, item: CargoItem): Entity {
  const model = CARGO_MODELS[item.kind]
  return createTutorialArrow({
    parent: ship,
    position: Vector3.create(item.x, model.arrowY, item.z),
    scale: model.arrowScale
  })
}

function hideItem(id: number, entity: Entity): void {
  const arrow = arrows.get(id)
  if (arrow !== undefined) removeTutorialArrow(arrow)
  arrows.delete(id)
  cancelArrival(entity)
  engine.removeEntity(entity)
  shown.delete(id)
  shownKinds.delete(id)
}

/** Mirrors the synced list onto the ship. */
function CargoMirrorSystem(): void {
  const ship = findNamed(EntityNames.Ship)
  if (ship === null || !hasCargoState()) return
  const items = getCargoItems()

  const present = new Set(items.map((item) => item.id))
  const clearedThroughId = getClearedThroughId()
  for (const [id, entity] of Array.from(shown)) {
    if (present.has(id)) continue
    const kind = shownKinds.get(id)
    const position = Transform.getOrNull(entity)?.position
    hideItem(id, entity)
    // Removal from the synced list means someone ate it, unless the deck was cleared.
    if (kind === undefined || id <= clearedThroughId) continue
    const model = CARGO_MODELS[kind]
    playSfx(model.removeSfx)
    if (position !== undefined) {
      const middle = Vector3.add(position, Vector3.create(0, model.centerY * model.scale, 0))
      playEatBurst(ship, middle, model.eatBurstColor)
    }
  }
  for (const item of items) {
    let entity = shown.get(item.id)
    if (entity === undefined) {
      entity = showItem(ship, item, seededFromSnapshot)
      shown.set(item.id, entity)
      shownKinds.set(item.id, item.kind)
    }
    if (!arrows.has(item.id) && !isArriving(entity)) arrows.set(item.id, showArrow(ship, item))
  }
  seededFromSnapshot = true
}

export function setupCargo(): void {
  nextCargoId = 1
  shown.clear()
  shownKinds.clear()
  arrows.clear()
  seededFromSnapshot = false
  resetCargoState()
  resetArrivals()
  resetEatBursts()
  if (isServer()) {
    createCargoState()
    engine.addSystem(CargoPickupServerSystem)
    return
  }
  engine.addSystem(CargoMirrorSystem)
  engine.addSystem(CargoArrivalSystem)
  engine.addSystem(CargoEatBurstSystem)
}
