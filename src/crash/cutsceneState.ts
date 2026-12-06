/**
 * Whether the crash cutscene is playing on this client. Its own module so the HUD and the arrows can
 * check it without importing the cutscene and everything it pulls in.
 */
let playing = false

export function isCutscenePlaying(): boolean {
  return playing
}

export function setCutscenePlaying(value: boolean): void {
  playing = value
}
