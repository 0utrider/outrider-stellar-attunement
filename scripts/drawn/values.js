import { AURAS, WEAPONS } from "./engine.js";

/**
 * How a setting says "drawn by the module". A border or attack setting is one string: a Sequencer
 * path, blank for nothing, or one of these values. Every key of 1.1 keeps its meaning.
 */
const DRAWN = "drawn:";

/** The value of both attack settings: which effect it is follows from the attack, and for Solar Weapon from its damage type. */
export const STRIKE = `${DRAWN}strike`;

export const isDrawn = (value) => String(value ?? "").startsWith(DRAWN);

/** Which look a Solar Weapon has for its damage type. Any other type is a cut. */
const BY_DAMAGE = { slashing: "slash", bludgeoning: "impact", piercing: "lance" };

/** [value, label] pairs for the Solar Weapon settings. */
export const weaponOptions = [[STRIKE, "Auto: by the weapon's damage type"], ...Object.entries(WEAPONS).map(([style, label]) => [`${DRAWN}${style}`, label])];

/** The look a Solar Weapon value names: its own, or the one for this damage type. */
export function weaponStyle(value, damageType) {
  const style = String(value ?? "").slice(DRAWN.length);
  return isDrawn(value) && Object.hasOwn(WEAPONS, style) ? style : BY_DAMAGE[damageType] ?? "slash";
}

/** The drawn aura an attunement has when nothing else can be used. */
export const defaultAura = (state) => `${DRAWN}${Object.keys(AURAS[state])[0]}`;

/** The aura style a value names. A style that is not one of this attunement's reads as the default. */
export function styleOf(state, value) {
  const style = String(value).slice(DRAWN.length);
  return style in AURAS[state] ? style : Object.keys(AURAS[state])[0];
}

/** [value, label] pairs for a border setting's list. */
export const auraOptions = (state) => Object.entries(AURAS[state]).map(([style, label]) => [`${DRAWN}${style}`, label]);
