import { MODULE_ID, OPTION } from "../constants.js";
import { effectValue, playerFor } from "../effect-choices.js";
import { getState } from "../state.js";
import { PALETTES } from "./engine.js";
import { LIGHTS, addLightAnimations } from "./light-shaders.js";
import { DEFAULT_PALETTE, paletteFor } from "./palette.js";
import { isCalm } from "./stage.js";

/**
 * The light an attuned Solarian gives off. Photon has one from the system: "Effect: Solar Weapon" has a
 * TokenLight rule, and every client works the token's light out from it. This changes that light's color
 * and animation. Graviton has none in the system, so this adds one, off by default.
 *
 * Every client does it while it prepares the actor. Nothing is stored on the token or the actor.
 */

/**
 * What can be picked: [label, Foundry's animation, other light data it needs]. Left out after testing them at this size: the ones that
 * ignore the light's color (Chroma, both rainbows) and the ones hardly seen past the token's own art, in any
 * mix of bright and dim (Light Dome, Hexa Dome, Energy Field).
 */
const EFFECTS = {
  photon: {
    system: ["Star Light (the system's own)"],
    steady: ["Steady", { type: null }],
    wind: ["Solar Wind", { type: LIGHTS.wind }, { alpha: 0.12, coloration: 1 }],
    starfire: ["Starfire", { type: LIGHTS.starfire }, { alpha: 0.12, coloration: 1 }],
    sunburst: ["Sunburst", { type: "sunburst" }, { alpha: 0.15 }], // bright at the middle, where the token is
    torch: ["Flickering Light", { type: "torch" }],
    pulse: ["Pulse", { type: "pulse" }],
    windSound: ["Solar Wind, sound-reactive: the music blows outward", { type: LIGHTS.windSound }, { alpha: 0.13, coloration: 1 }],
    sound: ["Sound-Reactive: pulled in by the music", { type: "reactivepulse", speed: 8, intensity: 2, reverse: true }, { alpha: 0.15 }],
    off: ["No light"],
  },
  graviton: {
    off: ["No light"],
    steady: ["Steady", { type: null }],
    accretion: ["Accretion", { type: LIGHTS.accretion }, { alpha: 0.2, coloration: 1 }],
    vortex: ["Vortex", { type: "vortex" }],
    emanation: ["Mysterious Emanation", { type: "emanation" }],
    wave: ["Waves falling in", { type: "wave", reverse: true }],
    fog: ["Swirling Fog", { type: "fog" }],
    smoke: ["Smoke Patch", { type: "smokepatch" }],
    accretionSound: ["Accretion, sound-reactive: the music spirals in", { type: LIGHTS.accretionSound }, { alpha: 0.24, coloration: 1 }],
    sound: ["Sound-Reactive: swells with the music", { type: "reactivepulse", speed: 8, intensity: 2 }, { bright: 5, alpha: 0.15 }], // Foundry scales this one by the bright part: dim only stands still
  },
};

/** { value: label } for a setting's list. The first one is the default. */
export const lightChoices = (state) => Object.fromEntries(Object.entries(EFFECTS[state]).map(([id, [label]]) => [id, label]));

/**
 * How strongly the light colors what it falls on: [label, white mixed into the color]. A pure color turns token art that color: red hair goes green in a green light.
 */
const TINTS = {
  full: ["Full color", 0],
  strong: ["Strong", 0.25],
  subtle: ["Subtle: a hint of color", 0.5],
  faint: ["Faint: nearly white", 0.7],
};
export const DEFAULT_TINT = "subtle";
export const tintChoices = Object.fromEntries(Object.entries(TINTS).map(([id, [label]]) => [id, label]));

/** The color with as much white in it as the setting asks for. */
function tinted(color) {
  const [, white] = TINTS[game.settings.get(MODULE_ID, "light.tint")] ?? TINTS[DEFAULT_TINT];
  const { Color } = foundry.utils;
  return Color.from(color).mix(Color.from("#ffffff"), white).css;
}

const PHOTON_OPTION = `${OPTION}:photon`;
const DEFAULT_COLOR = PALETTES[DEFAULT_PALETTE].photon.main;
/**
 * The Graviton light: as far as the system's Photon one, and dim only. Bright light washes the color out with
 * white. Alpha is how strongly the color is laid over everything: at 0.6 it lit token art as bright as day and
 * made it flat, at 0.3 the art looks dimly lit and the effects still show. Photon keeps the system's bright part: Pulse and Flickering Light hardly move without it.
 */
const GRAVITON_LIGHT = { bright: 0, dim: 10, alpha: 0.3, coloration: 101 };
/** Under any light an item gives (100), so a torch in the hand still counts. */
const GRAVITON_PRIORITY = 90;

/** The light rule of the Photon attunement, and not another light on the same actor. */
const isPhotonLight = (rule) => Array.isArray(rule.predicate) && rule.predicate.includes(PHOTON_OPTION);

/** Foundry does not calm its sound-reactive light in photosensitive mode: that user gets it as a steady one. */
const animated = (animation) => ({ speed: 5, intensity: 5, reverse: false, ...animation, ...(animation.type === "reactivepulse" && isCalm() ? { type: null } : {}) });

/**
 * The effect picked for this actor's light: the player's, else the GM's. The rules give Graviton no light, so
 * whether there is one is the GM's to say: a player's pick counts only while the GM has it on.
 */
function pickFor(state, user) {
  if (state === "graviton" && game.settings.get(MODULE_ID, "light.graviton") === "off") return "off";
  const value = effectValue(`light.${state}`, user, (own) => Object.hasOwn(EFFECTS[state], own));
  return Object.hasOwn(EFFECTS[state], value) ? value : Object.keys(EFFECTS[state])[0];
}

/** The system's Photon light as it should be, or null for none. */
function photonLight(light, actor) {
  const user = playerFor(actor);
  const pick = pickFor("photon", user);
  if (pick === "off") return null;
  const changed = { ...light };
  const { main } = paletteFor(user).photon;
  const own = main !== DEFAULT_COLOR && game.settings.get(MODULE_ID, "light.color");
  if (own) changed.color = tinted(main);
  // A little stronger than the system's own (0.2), so that the movement shows.
  if (pick !== "system") {
    const [, animation, extra] = EFFECTS.photon[pick];
    Object.assign(changed, { alpha: 0.25, ...extra, animation: animated(animation) });
    if (!own && light.color) changed.color = tinted(light.color);
  }
  return changed;
}

/** Light data for a Graviton-attuned actor, or null for none. */
function gravitonLight(actor) {
  const user = playerFor(actor);
  const pick = pickFor("graviton", user);
  if (pick === "off") return null;
  const [, animation, extra] = EFFECTS.graviton[pick];
  const color = tinted(paletteFor(user).graviton.main);
  return new foundry.data.LightData({ ...GRAVITON_LIGHT, ...extra, color, animation: animated(animation) }).toObject();
}

const WRAPPED = Symbol.for(`${MODULE_ID}.light`);

/** Replaces a method once per page, however often `init` runs. */
function wrap(proto, name, make) {
  if (Object.hasOwn(proto, WRAPPED)) return;
  const original = proto[name];
  proto[WRAPPED] = true;
  proto[name] = make(original);
}

/** Adds our own light effects, and hooks into the system's rules. It keeps its API under game.pf2e, in Starfinder worlds too. */
export function watchLights() {
  addLightAnimations();
  const { TokenLight, RollOption } = game.pf2e?.RuleElements?.builtin ?? {};
  if (typeof TokenLight?.prototype.getLightData !== "function" || !RollOption) {
    console.warn(`${MODULE_ID} | The system's rules for token light were not found: the light stays as the system makes it.`);
    return;
  }
  // In both, a failure means it is too early in the page load to know the player. The pass on ready puts it right.
  wrap(TokenLight.prototype, "getLightData", (original) => function (...args) {
    const light = original.apply(this, args);
    try {
      return light && isPhotonLight(this) ? photonLight(light, this.actor) : light;
    } catch {
      return light;
    }
  });
  wrap(RollOption.prototype, "afterPrepareData", (original) => function (...args) {
    original?.apply(this, args);
    if (this.option !== OPTION || this.selection !== "graviton") return;
    try {
      const value = gravitonLight(this.actor);
      if (value) (this.actor.tokenActiveEffectChanges.final ??= []).push({ type: "override", key: "light", value, priority: GRAVITON_PRIORITY, phase: "final" });
    } catch { /* see above */ }
  });
}

/** Works the light out again for every attuned token in view, on this client. */
function refreshLights() {
  if (!canvas.ready) return;
  const tokens = canvas.tokens.placeables.filter((token) => ["photon", "graviton"].includes(getState(token.actor)));
  if (!tokens.length) return;
  for (const actor of new Set(tokens.map((token) => token.actor))) actor.reset();
  for (const token of tokens) {
    token.document.reset();
    token.initializeLightSource();
  }
  canvas.perception.update({ refreshLighting: true, refreshVision: true });
}

// Saving the settings panel can change several settings in a row: one pass for all of them.
let timer = null;
export function refreshLightsSoon() {
  clearTimeout(timer);
  timer = setTimeout(refreshLights, 100);
}
