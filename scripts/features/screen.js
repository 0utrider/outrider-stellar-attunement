import { MODULE_ID } from "../constants.js";
import { refreshAuras } from "../drawn/auras.js";
import { animationModulesActive } from "../sequencer.js";
import { showBordersHere } from "./borders.js";

/**
 * What one user sees, as opposed to what the table gets (scripts/screen.js has the questions the
 * drawing code asks). The switches are saved per user and not per browser: a GM often has a second
 * user open in the same browser, for a shared screen, and that one keeps its effects.
 */

const refresh = () => {
  refreshAuras();
  showBordersHere();
};

/** Until 1.2 one setting per browser, "drawn.mode", did this for the drawn effects only. Carried over once. */
async function carryOver() {
  const old = game.settings.get(MODULE_ID, "drawn.mode");
  if (old === "animated") return;
  await game.settings.set(MODULE_ID, "screen.auras", old);
  if (old === "off") {
    await game.settings.set(MODULE_ID, "screen.attacks", false);
    await game.settings.set(MODULE_ID, "screen.abilities", false);
  }
  await game.settings.set(MODULE_ID, "drawn.mode", "animated");
}

export const screen = {
  id: "screen",
  label: "Your screen",
  hint: "Only what you see. Nobody else is affected, and nothing changes for your character. Token art, ring colors and light are part of the scene and stay.",
  groups: {
    kinds: { label: "Which effects you see", keys: ["screen.auras", "drawn.smooth", "screen.borders", "screen.attacks", "screen.abilities"] },
    other: { label: "Button and messages", keys: ["tokenHud", "notify"] },
  },
  settings: {
    "screen.effects": {
      name: "Show effects on your screen",
      hint: "Off: you see none of the effects below, and everyone else still does. Your choices below are kept for when you turn it on again.",
      scope: "user", type: Boolean, default: true, onChange: refresh,
    },
    "screen.auras": {
      name: "Auras",
      hint: "The glow the module draws around an attuned token. Still: it is there but does not move. Foundry's photosensitive mode also calms it.",
      scope: "user", type: String, default: "animated", choices: { animated: "Animated", still: "Still", off: "Hidden" }, onChange: refresh,
    },
    "drawn.smooth": {
      name: "Smooth auras",
      hint: "Off: auras move at 30 frames a second, which is easier on the graphics card. On: as fast as Foundry's Maximum Framerate allows. Saved in this browser.",
      scope: "client", type: Boolean, default: false,
    },
    "screen.borders": {
      name: "JB2A token borders",
      hint: "The JB2A clips around attuned tokens, where one was picked in place of an aura.",
      scope: "user", type: Boolean, default: true, onChange: refresh, showIf: animationModulesActive,
    },
    "screen.attacks": {
      name: "Attacks",
      hint: "Solar Weapon and Solar Flare, drawn or JB2A.",
      scope: "user", type: Boolean, default: true,
    },
    "screen.abilities": {
      name: "Abilities and attunement changes",
      hint: "Supernova, Black Hole, the burst when an attunement changes, and the flash of the token ring.",
      scope: "user", type: Boolean, default: true,
    },
    tokenHud: {
      name: "Token HUD button",
      hint: "Show a Stellar Attunement cycle button on the Token HUD for Solarians. Saved in this browser.",
      scope: "client", type: Boolean, default: true,
    },
    notify: {
      name: "Show notification",
      hint: "Pop a notification when you change an attunement with the macro or the Token HUD. Saved in this browser.",
      scope: "client", type: Boolean, default: false,
    },
  },
  init() {},
  ready: carryOver,
};
