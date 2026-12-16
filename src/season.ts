/**
 * The seasonal promotion the scene is dressed for. Seasonal code reads this: the Christmas cow, presents instead of
 * corn, snow, Santa hats and the festive bunker.
 *
 * Change it with `npm run season -- <season>` (tools/season.mjs), not by hand: the script also writes the seasonal
 * block of `.dclignore`. What is placed in the Creator Hub (the Planet entity's model, the ship's ChristmasLights)
 * is switched there by hand; the script prints the steps.
 */
export type Season = 'normal' | 'christmas'

export const SEASON: Season = 'christmas'

export const IS_CHRISTMAS: boolean = SEASON === 'christmas'
