/**
 * The seasonal promotion the scene is dressed for. Everything seasonal reads this: the Christmas cow, presents
 * instead of corn, snow, Santa hats, the festive bunker and the ship's Christmas lights.
 *
 * Change it with `npm run season -- <season>` (tools/season.mjs), not by hand: the script also switches what code
 * cannot, the planet model in `assets/scene/main.composite` and the seasonal block of `.dclignore`.
 */
export type Season = 'normal' | 'christmas'

export const SEASON: Season = 'christmas'

export const IS_CHRISTMAS: boolean = SEASON === 'christmas'
