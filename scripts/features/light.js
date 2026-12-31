import { DEFAULT_TINT, lightChoices, refreshLightsSoon, tintChoices, watchLights } from "../drawn/light.js";
import { featureHooks } from "../feature-hooks.js";

const hooks = featureHooks("light");

/** The light an attuned Solarian sheds: its effect for each attunement, and its color (scripts/drawn/light.js). */
export const light = {
  id: "light",
  label: "Solarian light",
  hint: "The light an attuned Solarian sheds, in the colors of the Drawn effects page. It is real light: it lights the map and other tokens can be seen by it. The sound-reactive ones follow any sound Foundry plays, on each player's own computer.",
  settings: {
    "light.tint": {
      name: "Color strength",
      hint: "How much the light colors the map and the tokens in it. Less strength mixes more white into the light. The auras keep their full color.",
      scope: "world", type: String, default: DEFAULT_TINT, choices: tintChoices, onChange: refreshLightsSoon,
    },
    "light.photon": {
      name: "Photon light", hint: "The system gives a Photon-attuned Solarian this light while their Solar Weapon is out: 5 feet bright, 10 feet dim.",
      player: true, scope: "world", type: String, default: "system", choices: lightChoices("photon"), onChange: refreshLightsSoon,
    },
    "light.color": {
      name: "Color the Photon light",
      hint: "The light takes the Photon main color. With the default color, or off, it keeps the system's gold.",
      scope: "world", type: Boolean, default: true, onChange: refreshLightsSoon,
    },
    "light.graviton": {
      name: "Graviton light", hint: "The system gives Graviton no light, so this is off by default. When on, a Graviton-attuned Solarian always sheds it, in the Graviton main color: 10 feet of dim light (the sound-reactive one is bright for 5 of them). While this is off, players cannot turn it on for themselves.",
      playerHint: "Only while the GM has a Graviton light on.", playerNeeds: (form) => form.value("light.graviton") !== "off",
      player: true, scope: "world", type: String, default: "off", choices: lightChoices("graviton"), onChange: refreshLightsSoon,
    },
  },
  init() {
    hooks.clear();
    watchLights();
    // Only the tokens in view are worked out again when a setting changes: the others when their scene is opened.
    hooks.on("canvasReady", refreshLightsSoon);
  },
  ready: refreshLightsSoon,
};
