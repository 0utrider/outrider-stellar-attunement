import { MODULE_ID } from "../constants.js";
import { playerEffectsOn, storedChoice } from "../effect-choices.js";
import { PALETTES } from "./engine.js";

/**
 * The colors of the drawn effects: a preset, and up to three colors per attunement that replace the
 * preset's. One palette colors the aura, the attacks, the abilities and the token ring.
 *
 * A player's own preset replaces the GM's preset and the GM's own colors with it, so the two never
 * mix. A player who only picks single colors changes those in the GM's palette.
 */

export const DEFAULT_PALETTE = Object.keys(PALETTES)[0];
export const PARTS = ["main", "core", "edge"];
export const colorKey = (state, part) => `palette.${state}.${part}`;

/** A color as "#rrggbb", or null for none or one that cannot be read. */
export function css(value) {
  if (value === null || value === undefined || value === "") return null;
  const color = foundry.utils.Color.from(value);
  return color.valid ? color.css : null;
}

/** Layers of choices, the strongest last. Each is a function from setting key to value. */
function build(layers) {
  const start = layers.findLastIndex((get) => get("palette") in PALETTES);
  const used = layers.slice(Math.max(start, 0));
  const preset = PALETTES[start < 0 ? DEFAULT_PALETTE : layers[start]("palette")];
  const palette = {};
  for (const state of ["photon", "graviton"]) {
    palette[state] = { ...preset[state] };
    for (const part of PARTS) for (const get of used) palette[state][part] = css(get(colorKey(state, part))) ?? palette[state][part];
  }
  return palette;
}

const world = (key) => game.settings.get(MODULE_ID, key);
const hasChoices = (user) => !!user && !user.isGM && playerEffectsOn();

/** The palette for a token's player (playerFor), or the GM's for null. */
export const paletteFor = (user) => build(hasChoices(user) ? [world, (key) => storedChoice(user, key)] : [world]);

/** The palette as the settings panel shows it, saved or not. `prefix`: of a player's own fields. */
export const paletteInForm = (form, prefix = "") => build(prefix ? [world, (key) => form.value(`${prefix}${key}`)] : [(key) => form.value(key)]);

/** True when this player picked colors of their own. */
export const ownPalette = (user) => hasChoices(user)
  && ["palette", ...["photon", "graviton"].flatMap((state) => PARTS.map((part) => colorKey(state, part)))].some((key) => !!storedChoice(user, key));
