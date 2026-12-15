/**
 * Client-only player settings, changed from the settings popup (`ui/layers/settings.layer.tsx`).
 * Not persisted yet: every visit starts from the defaults.
 * Domains read a setting with its getter or react to changes with `onSettingsChanged`.
 */

export type Settings = {
  /** True hands the camera back to the Explorer's own first/third-person camera instead of the saucer camera. */
  defaultCameraControl: boolean
  /** Background music. Off until the player turns it on in settings. */
  musicEnabled: boolean
  /**
   * "LMAO Mode": the native nametags are hidden around the ship and custom nameplates show the alienized names
   * ('AYY' / 'LMAO' in color). Off shows Decentraland's own nametags.
   */
  lmaoMode: boolean
}

const settings: Settings = {
  defaultCameraControl: false,
  musicEnabled: false,
  lmaoMode: false
}

const listeners: Array<(settings: Readonly<Settings>) => void> = []

export function getSettings(): Readonly<Settings> {
  return settings
}

/** Calls `listener` after every change. */
export function onSettingsChanged(listener: (settings: Readonly<Settings>) => void): void {
  listeners.push(listener)
}

export function updateSettings(changes: Partial<Settings>): void {
  let changed = false
  for (const key of Object.keys(changes) as Array<keyof Settings>) {
    const value = changes[key]
    if (value === undefined || settings[key] === value) continue
    settings[key] = value
    changed = true
  }
  if (!changed) return
  for (const listener of listeners) listener(settings)
}
