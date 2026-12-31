import { MODULE_ID } from "../constants.js";
import { playerFor } from "../effect-choices.js";
import { featureHooks } from "../feature-hooks.js";
import { animationModulesActive } from "../sequencer.js";
import { getState } from "../state.js";
import { systemFlags } from "../system.js";
import { refreshAuras, watchAuras } from "../drawn/auras.js";
import { PALETTES } from "../drawn/engine.js";
import { refreshLightsSoon } from "../drawn/light.js";
import { DEFAULT_PALETTE, PARTS, colorKey, paletteFor } from "../drawn/palette.js";
import { isSeen, playDrawn, spotOf } from "../drawn/stage.js";
import { cardFacts } from "./action-watcher.js";
import { afterDice, sourceTokenFor } from "./attacks.js";
import { refreshRingsSoon } from "./ring.js";

/**
 * The effects this module draws itself: their colors, what each player's own screen shows, and the
 * two that have no other setting (the attunement change, and Supernova and Black Hole).
 *
 * The auras are chosen on the Token borders page and the attacks on the Attack animations page, each
 * beside the JB2A clips (scripts/drawn/values.js).
 */

const hooks = featureHooks("drawn");

/** Feats with an effect of their own: the attunement each needs, and how far it reaches in feet. */
const FEATS = { supernova: { state: "photon", feet: 30 }, "black-hole": { state: "graviton", feet: 30 } };

const recolor = () => {
  refreshAuras();
  refreshRingsSoon();
  refreshLightsSoon();
};

/** The card of Supernova or Black Hole. Every client that can see the card draws it. */
async function onCard(message) {
  const flags = systemFlags(message);
  if (!flags?.origin || flags.context || !message.isContentVisible || !game.settings.get(MODULE_ID, "drawn.feats")) return;
  const { slug } = cardFacts(flags.origin);
  const feat = Object.hasOwn(FEATS, slug ?? "") ? FEATS[slug] : null;
  const source = feat && canvas.ready ? sourceTokenFor(message) : null;
  if (!source || !isSeen(source) || getState(source.actor) !== feat.state) return;
  const from = spotOf(source);
  const reach = (feat.feet / canvas.dimensions.distance) * canvas.dimensions.size + from.r;
  const others = canvas.tokens.placeables.filter((token) => token !== source && isSeen(token));
  // Black Hole pulls whoever the player picked. Supernova hits everyone around, so what it reaches is told by distance.
  const hit = slug === "black-hole"
    ? others.filter((token) => message.author?.targets?.has(token))
    : others.filter((token) => Math.hypot(token.center.x - from.x, token.center.y - from.y) <= reach);
  await afterDice(message);
  await playDrawn("feat", paletteFor(playerFor(source.actor) ?? message.author), feat.state, { from, targets: hit.map(spotOf), reach });
}

const COLOR_HINTS = {
  main: "The color it reads as. Blank: the preset's.",
  core: "The hottest part. Blank: the preset's.",
  edge: "What it fades to. Blank: the preset's.",
};
const PART_NAMES = { main: "main color", core: "hottest part", edge: "fades to" };

const groups = {};
const colors = {};
for (const [state, label] of [["photon", "Photon"], ["graviton", "Graviton"]]) {
  groups[state] = { label: `${label}: your own colors`, keys: PARTS.map((part) => colorKey(state, part)) };
  for (const part of PARTS) {
    colors[colorKey(state, part)] = {
      name: `${label} ${PART_NAMES[part]}`, hint: COLOR_HINTS[part], color: true, state, blank: "the preset's",
      player: true, scope: "world", type: String, default: "", onChange: recolor,
    };
  }
}

export const drawnEffects = {
  id: "drawn",
  label: "Drawn effects",
  hint: "Effects the module draws itself, with no other module. The colors here are for the auras, attacks and abilities, and for the token ring while its own colors are at their defaults. JB2A clips keep their own colors. Pick auras under Token borders and attacks under Attack animations.",
  playerHint: "What you see on your own screen of the effects the module draws. Nobody else is affected.",
  groups,
  settings: {
    palette: {
      name: "Colors", hint: "A pair for Photon and Graviton. Single colors can be replaced below.", palette: true,
      player: true, scope: "world", type: String, default: DEFAULT_PALETTE, choices: Object.fromEntries(Object.entries(PALETTES).map(([id, { label }]) => [id, label])), onChange: recolor,
    },
    "drawn.change": {
      name: "Effect when the attunement changes",
      hint: "Photon flares out, Graviton falls in. On by default unless Sequencer and JB2A are active.",
      scope: "world", type: Boolean, default: () => !animationModulesActive(),
    },
    "drawn.feats": {
      name: "Supernova and Black Hole",
      hint: "Posting the feat's card in the attunement it needs plays its effect. Black Hole pulls at the player's targets. Supernova is drawn at 30 feet. On by default unless Sequencer and JB2A are active.",
      scope: "world", type: Boolean, default: () => !animationModulesActive(),
    },
    "drawn.mode": {
      name: "Drawn effects on my screen",
      hint: "Changes only what you see. Still: auras do not move. Off: no drawn effects at all. Foundry's photosensitive mode also calms them.",
      scope: "client", type: String, default: "animated", choices: { animated: "Animated", still: "Still auras", off: "Off" }, onChange: refreshAuras,
    },
    "drawn.smooth": {
      name: "Smooth auras",
      hint: "Off: auras move at 30 frames a second, which is easier on the graphics card. On: as fast as Foundry's Maximum Framerate allows. Attacks and abilities always do.",
      scope: "client", type: Boolean, default: false,
    },
    ...colors,
  },
  init() {
    hooks.clear();
    watchAuras(hooks);
    hooks.on("createChatMessage", (message) => {
      onCard(message).catch((err) => console.warn(`${MODULE_ID} | Ability effect failed`, err));
    });
  },
};
