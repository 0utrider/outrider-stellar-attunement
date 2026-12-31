/**
 * The module's settings pages, as data for the Outpost Panel, which draws them
 * (scripts/lib/outpost-bridge.js). Settings and their texts come from the feature registry
 * (scripts/features/index.js): one page per feature that has settings, in registry order, with
 * the feature's `groups` as headings on it.
 *
 * The panel leaves world settings out for players, so a player sees the settings kept in their
 * own browser and, when the GM allows it ("playerEffects"), the page "Your effects". That page
 * holds the player's own choice for every setting declared with `player: true`. Those are flags
 * on their User document, not settings (scripts/effect-choices.js), so they have field keys of
 * their own ("player:border.graviton") and `io` below reads and writes them.
 */
import { closePicker, colorControl, numberControl, pathControl } from "./apps/effect-controls.js";
import { MACRO_FOLDER_ID, MODULE_ID } from "./constants.js";
import { CHOICES_FLAG, choiceKey, clearChoices, playerEffectsOn, playersWithChoices, storedChoice } from "./effect-choices.js";
import { activeFeatures } from "./features/index.js";
import { animationModulesActive, jb2aActive, sequencerActive } from "./sequencer.js";

/** Field key prefix of a player's own choice. */
const PLAYER = "player:";

/** Page icons by feature id. */
const ICONS = {
  attunement: "fa-solid fa-sun",
  actionWatcher: "fa-solid fa-comments",
  borders: "fa-solid fa-circle-notch",
  ring: "fa-solid fa-ring",
  attacks: "fa-solid fa-burst",
  playerEffects: "fa-solid fa-users-gear",
  combatEnd: "fa-solid fa-flag-checkered",
};

/** The switch that turns a whole feature on: the feature's other fields are greyed while it is off. */
const SWITCHES = { actionWatcher: "actionWatcher", borders: "borders", ring: "ring", attacks: "attacks" };
/** Works with its feature's switch off too. */
const STANDALONE = new Set(["actionWatcher.initiative"]);
const needs = (feature, key) => {
  const main = SWITCHES[feature.id];
  return main && main !== key && !STANDALONE.has(key) ? { needs: [main, true] } : {};
};

// --- values ------------------------------------------------------------------------------------

/** A setting's declaration in the feature registry. */
const dataOf = (key) => activeFeatures().find((feature) => feature.settings?.[key])?.settings[key];
const ownKey = (key) => (key.startsWith(PLAYER) ? key.slice(PLAYER.length) : null);
const defaultOf = (key) => game.settings.settings.get(`${MODULE_ID}.${key}`)?.default;

/** One choice in the player's flag, null for a blank one. The other choices are left as they are. */
const store = (key, value) => game.user.setFlag(MODULE_ID, CHOICES_FLAG, { [choiceKey(key)]: value });

const io = {
  read(key) {
    const own = ownKey(key);
    return own ? storedChoice(game.user, own) ?? "" : game.settings.get(MODULE_ID, key);
  },
  async write(key, value) {
    const own = ownKey(key);
    if (!own) return game.settings.set(MODULE_ID, key, value);
    const { range } = dataOf(own);
    const kept = typeof value === "number" && range ? Math.min(range.max, Math.max(range.min, value)) : value;
    return store(own, kept === "" ? null : kept);
  },
  async clear(key) {
    const own = ownKey(key);
    return own ? store(own, null) : game.settings.set(MODULE_ID, key, defaultOf(key));
  },
  /** A player's own choice goes back to blank, which is the GM's setting. */
  defaultOf: (key) => (ownKey(key) ? "" : defaultOf(key)),
};

// --- fields ------------------------------------------------------------------------------------

/**
 * What a preview needs, from the form as it stands, saved or not. A player's own scale may be
 * blank, and they have no field for the layer: the GM's settings fill in.
 */
const previewFor = (data, prefix = "") => (form) => {
  const linked = data.previewWith ?? {};
  const options = {};
  if (linked.scale) {
    const own = form.value(`${prefix}${linked.scale}`);
    const scale = Number(own === "" ? form.value(linked.scale) : own);
    if (Number.isFinite(scale) && scale > 0) options.scale = scale;
  }
  if (linked.below) options.below = form.value(linked.below) === true;
  return options;
};

/** How a setting is drawn. */
function control(key, data) {
  if (data.choices) return { type: "select", options: Object.entries(data.choices) };
  if (data.type === Boolean) return { type: "switch" };
  if (data.type === Number) return { type: "range", ...data.range };
  const defaultText = defaultOf(key) || "blank";
  if (data.color) return { type: "custom", defaultText, render: colorControl({ name: data.name }) };
  return { type: "custom", defaultText, render: pathControl({ kind: data.picker, name: data.name, preview: previewFor(data) }) };
}

function field(feature, key) {
  const data = feature.settings[key];
  return { key, label: data.name, hint: data.hint, ...control(key, data), ...needs(feature, key) };
}

/** A player's own choice: always something that can be left blank, showing what blank uses. */
function playerField(feature, key) {
  const data = feature.settings[key];
  const inherit = () => game.settings.get(MODULE_ID, key);
  const name = data.name;
  const render = data.color
    ? colorControl({ name, inherit })
    : data.type === Number
      ? numberControl({ name, range: data.range, inherit })
      : pathControl({ kind: data.picker, name, inherit, preview: previewFor(data, PLAYER) });
  return { key: `${PLAYER}${key}`, type: "custom", label: name, defaultText: "the GM's setting", render, ...needs(feature, key) };
}

// --- pages -------------------------------------------------------------------------------------

const PACKAGES = {
  Sequencer: { active: sequencerActive, url: "https://foundryvtt.com/packages/sequencer" },
  JB2A: { active: jb2aActive, url: "https://foundryvtt.com/packages/JB2A_DnD5e" },
};

/** Greys a feature that needs Sequencer and JB2A while they are not both active, and links to what is missing. */
function animationStatus(feature) {
  if (feature.requires !== "animations" || animationModulesActive()) return null;
  const missing = Object.keys(PACKAGES).filter((name) => !PACKAGES[name].active());
  const which = missing.length > 1 ? "Neither is" : `${missing[0]} is not`;
  return { usable: false, note: `Needs Sequencer and JB2A (the free JB2A works too). ${which} active in this world.`, link: PACKAGES[missing[0]].url };
}

/** A feature's setting keys as groups: the loose ones first, then one per group it declares. */
function grouped(feature, keys) {
  const named = Object.values(feature.groups ?? {});
  const inGroup = new Set(named.flatMap((group) => group.keys));
  return [
    { keys: keys.filter((key) => !inGroup.has(key)) },
    ...named.map((group) => ({ title: group.label, keys: group.keys.filter((key) => keys.includes(key)) })),
  ].filter((group) => group.keys.length);
}

function page(feature) {
  const groups = grouped(feature, Object.keys(feature.settings)).map(({ title, keys }) => ({ title, fields: keys.map((key) => field(feature, key)) }));
  if (feature.id === "playerEffects") groups.push(playersGroup());
  return {
    id: feature.id,
    label: feature.label,
    icon: ICONS[feature.id] ?? "fa-solid fa-sliders",
    status: () => animationStatus(feature) ?? { usable: true, note: feature.hint },
    groups,
  };
}

/** For the GM: which players have choices stored, and a button that removes them all. */
function playersGroup() {
  return {
    title: "Choices players have saved",
    status: () => {
      const users = playersWithChoices();
      return { usable: true, note: users.length ? `Saved by: ${users.map((user) => user.name).join(", ")}.` : "No player has saved a choice." };
    },
    fields: [{
      key: "clearPlayers",
      type: "button",
      gm: true,
      label: "Clear all choices",
      hint: "Removes them for good, so every token and attack is back on the GM's settings. Acts at once, after a confirmation, and does not wait for Save.",
      buttonLabel: "Clear all",
      icon: "fa-solid fa-user-xmark",
      disabled: () => !playersWithChoices().length,
      onClick: async (form) => {
        if (await confirmClear()) form.refresh();
      },
    }],
  };
}

async function confirmClear() {
  const users = playersWithChoices();
  if (!users.length) return false;
  const esc = foundry.utils.escapeHTML;
  const confirmed = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Clear players' choices" },
    content: `<p>Remove the effect choices saved by ${esc(users.map((user) => user.name).join(", "))}?</p><p>Their tokens and attacks go back to the GM's settings. This cannot be undone.</p>`,
    rejectClose: false,
  });
  if (confirmed) await clearChoices(users);
  return !!confirmed;
}

/** The player's own choices, one heading per group of each feature that has some. */
function playerPage() {
  const groups = activeFeatures().flatMap((feature) => {
    const keys = Object.keys(feature.settings ?? {}).filter((key) => feature.settings[key].player);
    return grouped(feature, keys).map(({ title, keys: mine }) => ({
      title: title ? `${feature.label}: ${title}` : feature.label,
      status: () => animationStatus(feature),
      fields: mine.map((key) => playerField(feature, key)),
    }));
  });
  return {
    id: "yourEffects",
    label: "Your effects",
    icon: "fa-solid fa-wand-magic-sparkles",
    status: () => ({
      usable: true,
      note: "Your own choices, and everyone sees them. They follow your assigned character, or a character only you own, whoever rolls for it. A blank field uses the GM's setting, shown in the field. The crossed circle sets a field to none: no border, no animation, or the token's own ring color.",
    }),
    groups,
  };
}

/** Read once the settings are registered, and again when the page for players comes or goes. */
export function declaration() {
  const pages = activeFeatures().filter((feature) => Object.keys(feature.settings ?? {}).length).map(page);
  if (!game.user.isGM && playerEffectsOn()) pages.push(playerPage());
  return {
    schema: 1,
    id: MODULE_ID,
    title: "Outrider's Stellar Attunement",
    image: `modules/${MODULE_ID}/assets/outrider-stellar-attunement.webp`,
    sections: pages,
    macros: { folder: MACRO_FOLDER_ID },
    io,
    onClose: closePicker,
  };
}

/** The GM turned player choices on or off: hands the panel a player's pages again. */
export function refreshPlayerPage() {
  if (game.user?.isGM !== false) return;
  const outpost = ["outrider-outpost", "outrider-outpost-dev"].map((id) => game.modules.get(id)).find((mod) => mod?.active);
  outpost?.api?.register(declaration());
}
