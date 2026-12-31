/**
 * Outrider's Stellar Attunement
 * Cycles a Solarian's Stellar Attunement and keeps token art in sync with it.
 *
 * Entry point only. Constants are in constants.js, settings in settings.js, and each area of
 * behavior is a feature under features/ (see features/index.js for the list and its order).
 */

import { MODULE_ID } from "./constants.js";
import { registerSettings } from "./settings.js";
import { declaration } from "./settings-declaration.js";
import { connectOutpost } from "./lib/outpost-bridge.js";
import { activeFeatures } from "./features/index.js";

// At the top level: it adds its own `init` listener. "menu" is the key of the settings window this
// module had before, so macros that open it by that key open the panel.
const openSettings = connectOutpost({
  declaration,
  packageId: MODULE_ID,
  name: "Stellar Attunement",
  icon: "osa-menu-icon", // the module icon, drawn by styles/main.css
  menuKey: "menu",
});

Hooks.once("init", () => {
  game.modules.get(MODULE_ID).api = { openSettings }; // the attunement feature adds the rest on ready
  registerSettings();
  for (const feature of activeFeatures()) {
    try {
      feature.init?.();
    } catch (err) {
      console.error(`${MODULE_ID} | ${feature.id} init failed`, err);
    }
  }
});

Hooks.once("ready", async () => {
  for (const feature of activeFeatures()) {
    try {
      await feature.ready?.();
    } catch (err) {
      console.error(`${MODULE_ID} | ${feature.id} ready failed`, err);
    }
  }
});
