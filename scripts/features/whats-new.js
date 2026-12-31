import { MODULE_ID } from "../constants.js";
import { defaultAura, isDrawn } from "../drawn/values.js";
import { animationModulesActive } from "../sequencer.js";
import { attacks } from "./attacks.js";
import { borders } from "./borders.js";

/**
 * What a world from before 1.2 gets once, from the active GM's client.
 *
 * 1. Borders: the drawn auras are the default now, also with JB2A. A GM who picked a JB2A clip of their own, for
 *    a border or an attack, keeps the JB2A look: a border left at its old default gets that clip as its saved value.
 *    With no such pick, a saved border that is the old default moves to the new one.
 * 2. A popup about the new effects, with a button to their page.
 */

/** How far this world is, in the setting "whatsNew". The popup comes back until it is closed. */
const STEP = { settled: 1, seen: 2 };

const STATES = ["graviton", "photon"];
const step = () => game.settings.get(MODULE_ID, "whatsNew");
const setStep = (value) => game.settings.set(MODULE_ID, "whatsNew", value);
const read = (key) => String(game.settings.get(MODULE_ID, key) ?? "").trim();
const isSaved = (key) => game.settings.storage.get("world").some((setting) => setting.key === `${MODULE_ID}.${key}`);

/** True if the GM saved a JB2A clip here that is not one of the old defaults (`drawn.clips`: one for each JB2A pack). */
const isOwnClip = ([key, { drawn }]) => {
  const value = read(key);
  return isSaved(key) && !!value && !isDrawn(value) && !drawn.clips.includes(value);
};
const hasOwnClips = () => [borders, attacks].some(({ settings }) => Object.entries(settings).filter(([, data]) => data.drawn).some(isOwnClip));

async function settleBorders() {
  const keep = hasOwnClips();
  for (const state of STATES) {
    const key = `border.${state}`;
    const { clip, clips } = borders.settings[key].drawn;
    if (keep && !isSaved(key)) await game.settings.set(MODULE_ID, key, clip());
    else if (!keep && clips.includes(read(key))) await game.settings.set(MODULE_ID, key, defaultAura(state));
  }
}

async function announce() {
  const lines = ["The module now draws its own effects: auras, attacks, abilities, and light."];
  if (hasOwnClips()) lines.push("You picked JB2A animations of your own, so your borders and attacks stay as they were.");
  else {
    if (STATES.every((state) => read(`border.${state}`) === defaultAura(state))) lines.push("The auras are now Radiance for Photon and Event Horizon for Graviton.");
    if (animationModulesActive()) lines.push("Attacks keep their JB2A animations until you pick others.");
  }
  lines.push("The Drawn effects page has the colors, the other effects, and a live preview.");
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: "New effects in Stellar Attunement", icon: "fa-solid fa-wand-magic-sparkles" },
    classes: ["osa-whats-new"],
    position: { width: 460 },
    content: lines.map((line) => `<p>${line}</p>`).join(""),
    buttons: [
      { action: "open", label: "Open Drawn effects", icon: "fa-solid fa-wand-magic-sparkles", default: true },
      { action: "close", label: "Not now", icon: "fa-solid fa-xmark" },
    ],
    rejectClose: false,
  });
  await setStep(STEP.seen);
  if (choice === "open") game.modules.get(MODULE_ID).api.openSettings("drawn");
}

export const whatsNew = {
  id: "whatsNew",
  init() {},
  /** Runs before the world content sync, which stores the version: a world without one is new, and has nothing to be told. */
  async ready() {
    if (!game.users.activeGM?.isSelf || step() >= STEP.seen) return;
    if (!game.settings.get(MODULE_ID, "syncedVersion")) return void (await setStep(STEP.seen));
    if (step() < STEP.settled) {
      await settleBorders();
      await setStep(STEP.settled);
    }
    announce().catch((err) => console.warn(`${MODULE_ID} | What's new`, err)); // not awaited: it waits for a click
  },
};
