/**
 * The seasonal promotion the scene is dressed for. Seasonal code reads this: the Christmas cow, presents instead of
 * corn, snow, Santa hats and the festive bunker.
 *
 * Change it with `npm run season -- <season>` (tools/season.mjs), not by hand: the script also switches what code
 * cannot, the planet model in `assets/scene/main.composite` and the seasonal block of `.dclignore`. Seasonal
 * entities placed in the Creator Hub (the ship's ChristmasLights) are switched there by hand.
 */
export type Season = 'normal' | 'christmas'

export const SEASON: Season = 'christmas'

export const IS_CHRISTMAS: boolean = SEASON === 'christmas'
