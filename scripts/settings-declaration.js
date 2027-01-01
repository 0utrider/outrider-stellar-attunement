/**
 * The module's settings pages, as data for the Outpost Panel, which draws them
 * (scripts/lib/outpost-bridge.js). Settings and their texts come from the feature registry
 * (scripts/features/index.js): one page per feature that has settings, in registry order, with
 * the feature's `groups` as headings on it.
 *
 * The panel leaves world settings out for players, so a player sees "Your screen" (what they see
 * themselves) and, when the GM allows it ("playerEffects"), the page "Your effects". That page
 * holds the player's own choice for every setting declared with `player: true`. Those are flags
 * on their User document, not settings (scripts/effect-choices.js), so they have field keys of
 * their own ("player:border.graviton") and `io` below reads and writes them.
 */
import { artControl } from "./apps/art-controls.js";
import { choiceControl, closePicker, colorControl, effectControl, numberControl, paletteControl } from "./apps/effect-controls.js";
import { closePreview, openPreview } from "./apps/effect-preview.js";
import { MACRO_FOLDER_ID, MODULE_ID } from "./constants.js";
import { CHOICES_FLAG, choiceKey, clearChoices, playerEffectsOn, playersWithChoices, storedChoice } from "./effect-choices.js";
import { paletteInForm } from "./drawn/palette.js";
import { saveArt } from "./features/attunement.js";
import { activeFeatures } from "./features/index.js";

/** Field key prefix of a player's own choice. */
const PLAYER = "player:";

/** Field key of the art page: not a setting either, its values are flags on the actors (scripts/apps/art-controls.js). */
const ART = "art";

/** Page icons by feature id. */
const ICONS = {
  screen: "fa-solid fa-eye",
  attunement: "fa-solid fa-sun",
  actionWatcher: "fa-solid fa-comments",
  drawn: "fa-solid fa-wand-sparkles",
  borders: "fa-solid fa-circle-notch",
  light: "fa-solid fa-lightbulb",
  ring: "fa-solid fa-ring",
  attacks: "fa-solid fa-burst",
  playerEffects: "fa-solid fa-users-gear",
  combatEnd: "fa-solid fa-flag-checkered",
};

/** The switch that turns a whole feature on: the feature's other fields are greyed while it is off. */
const SWITCHES = { actionWatcher: "actionWatcher", borders: "borders", ring: "ring", attacks: "attacks", screen: "screen.effects" };
/** Works with its feature's switch off too. */
const STANDALONE = new Set(["actionWatcher.initiative", "tokenHud", "notify"]);
/** Fields that depend on another one than their feature's switch. */
const NEEDS = { "drawn.smooth": (form) => form.value("screen.effects") && form.value("screen.auras") === "animated" };
const needs = (feature, key) => {
  if (NEEDS[key]) return { needs: NEEDS[key] };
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

/** Unsaved art by actor id. Written one character at a time, so one that fails does not stop the others. */
async function writeArt(edits) {
  const failed = [];
  for (const [id, art] of Object.entries(edits)) {
    try {
      await saveArt(game.actors.get(id), art);
    } catch (err) {
      console.error(`${MODULE_ID} | Could not save the art of actor ${id}`, err);
      failed.push(id);
    }
  }
  if (failed.length) throw new Error(`${failed.length} not saved`);
}

const io = {
  read(key) {
    if (key === ART) return {}; // the field holds unsaved edits only
    const own = ownKey(key);
    return own ? storedChoice(game.user, own) ?? "" : game.settings.get(MODULE_ID, key);
  },
  async write(key, value) {
    if (key === ART) return writeArt(value);
    const own = ownKey(key);
    if (!own) return game.settings.set(MODULE_ID, key, value);
    const { range } = dataOf(own);
    const kept = typeof value === "number" && range ? Math.min(range.max, Math.max(range.min, value)) : value;
    return store(own, kept === "" ? null : kept);
  },
  async clear(key) {
    if (key === ART) return; // a reset takes back unsaved edits, the characters keep their art
    const own = ownKey(key);
    return own ? store(own, null) : game.settings.set(MODULE_ID, key, defaultOf(key));
  },
  /** A player's own choice goes back to blank, which is the GM's setting. */
  defaultOf: (key) => (key === ART ? {} : ownKey(key) ? "" : defaultOf(key)),
};

// --- fields ------------------------------------------------------------------------------------

/**
 * What a preview needs, from the form as it stands, saved or not. A player's own scale may be
 * blank, and they have no field for the layer: the GM's settings fill in.
 */
const previewFor = (data, prefix = "") => (form) => {
  const linked = data.previewWith ?? {};
  const options = { palette: paletteInForm(form, prefix) };
  if (linked.scale) {
    const own = form.value(`${prefix}${linked.scale}`);
    const scale = Number(own === "" ? form.value(linked.scale) : own);
    if (Number.isFinite(scale) && scale > 0) options.scale = scale;
  }
  if (linked.below) options.below = form.value(linked.below) === true;
  return options;
};

/** The name of a drawn effect, for a value that is one. */
const drawnName = (data, value) => data.drawn?.options.find(([id]) => id === value)?.[1];

/** How a setting is drawn. */
function control(key, data) {
  if (data.palette) return { type: "custom", defaultText: data.choices[defaultOf(key)], render: paletteControl({ name: data.name }) };
  if (data.choices) return { type: "select", options: Object.entries(data.choices) };
  if (data.type === Boolean) return { type: "switch" };
  if (data.type === Number) return { type: "range", ...data.range };
  const defaultText = drawnName(data, defaultOf(key)) ?? (defaultOf(key) || data.blank || "blank");
  if (data.color) return { type: "custom", defaultText, render: colorControl({ name: data.name, blank: data.blank, state: data.state }) };
  return { type: "custom", defaultText, render: effectControl({ kind: data.picker, name: data.name, drawn: data.drawn, preview: previewFor(data) }) };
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
  let render;
  if (data.palette) render = paletteControl({ name, inherit, prefix: PLAYER });
  else if (data.choices) render = choiceControl({ name, choices: data.choices, inherit });
  else if (data.color) render = colorControl({ name, inherit, blank: data.blank, state: data.state, prefix: PLAYER });
  else if (data.type === Number) render = numberControl({ name, range: data.range, inherit });
  else render = effectControl({ kind: data.picker, name, drawn: data.drawn, inherit, prefix: PLAYER, preview: previewFor(data, PLAYER) });
  return { key: `${PLAYER}${key}`, type: "custom", label: name, defaultText: "the GM's setting", render, hint: data.playerHint, ...(data.playerNeeds ? { needs: data.playerNeeds } : needs(feature, key)) };
}

/** The button that opens the preview panel, first on every page with something it shows. */
const previewButton = (page, prefix = "") => ({
  fields: [{
    key: `openPreview.${page}`, // the panel refuses a key that is on two pages
    type: "button",
    label: "See it before you save",
    hint: "A panel with the effects as they are set here, live. Only you see it.",
    buttonLabel: "Open the preview",
    icon: "fa-solid fa-eye",
    onClick: (form) => openPreview(form, prefix),
  }],
});
const PREVIEWED = new Set(["drawn", "borders", "attacks"]);

// --- pages -------------------------------------------------------------------------------------

/** A feature's setting keys as groups: the loose ones first, then one per group it declares. */
function grouped(feature, keys) {
  const named = Object.values(feature.groups ?? {});
  const inGroup = new Set(named.flatMap((group) => group.keys));
  return [
    { keys: keys.filter((key) => !inGroup.has(key)) },
    ...named.map((group) => ({ title: group.label, keys: group.keys.filter((key) => keys.includes(key)) })),
  ].filter((group) => group.keys.length);
}

/** The settings a page shows: not those that can do nothing in this world. */
const keysOn = ({ settings }) => Object.keys(settings).filter((key) => settings[key].showIf?.() ?? true);

function page(feature) {
  const groups = grouped(feature, keysOn(feature)).map(({ title, keys }) => ({ title, fields: keys.map((key) => field(feature, key)) }));
  if (feature.id === "playerEffects") groups.push(playersGroup());
  if (PREVIEWED.has(feature.id) && game.user.isGM) groups.unshift(previewButton(feature.id));
  return {
    id: feature.id,
    label: feature.label,
    icon: ICONS[feature.id] ?? "fa-solid fa-sliders",
    status: () => ({ usable: true, note: feature.hint }),
    groups,
  };
}

/** Token and portrait art per character: a player's own, or all of them for the GM. */
function artPage() {
  const off = () => [["tokenArt", "Token art swaps"], ["portraitArt", "Portrait swaps"]].filter(([key]) => !game.settings.get(MODULE_ID, key)).map(([, name]) => name);
  return {
    id: "art",
    label: "Token and portrait art",
    icon: "fa-solid fa-image-portrait",
    status: () => ({ usable: true, note: "Art for each attunement. A blank field uses the usual file: the base art, then the same name with -1 for Graviton and -2 for Photon. Tokens can be images or videos, portraits are images." }),
    groups: [{
      status: () => {
        const now = off();
        return now.length ? { usable: true, note: `Off in this world: ${now.join(" and ").toLowerCase()}. What you set here is kept for when the GM turns it on.` } : null;
      },
      fields: [{ key: ART, type: "custom", label: game.user.isGM ? "Solarians" : "Your Solarians", defaultText: "what is saved", render: artControl() }],
    }],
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
      fields: mine.map((key) => playerField(feature, key)),
    }));
  });
  return {
    id: "yourEffects",
    label: "Your effects",
    icon: "fa-solid fa-wand-magic-sparkles",
    status: () => ({
      usable: true,
      note: "How your character's effects look, for everyone at the table. To hide effects only for yourself, use the page Your screen. Your choices follow your assigned character, or a character only you own, whoever rolls for it. A blank field uses the GM's setting, shown in the field. To have nothing where the GM set something, pick No border or No animation, or the crossed circle beside a ring color.",
    }),
    groups: [previewButton("yourEffects", PLAYER), ...groups],
  };
}

/** Read once the settings are registered, and again when the page for players comes or goes. */
export function declaration() {
  const pages = activeFeatures().filter((feature) => Object.keys(feature.settings ?? {}).length).map(page);
  const take = (id) => pages.splice(pages.findIndex((each) => each.id === id), 1);
  const first = take("screen");
  if (game.user.isGM) first.push(...take("attunement"));
  else if (playerEffectsOn()) first.push(playerPage());
  pages.unshift(...first, artPage());
  return {
    schema: 1,
    id: MODULE_ID,
    title: "Outrider's Stellar Attunement",
    image: `modules/${MODULE_ID}/assets/outrider-stellar-attunement.webp`,
    sections: pages,
    macros: { folder: MACRO_FOLDER_ID },
    io,
    onClose: () => {
      closePicker();
      closePreview();
    },
  };
}

/** The GM turned player choices on or off: hands the panel a player's pages again. */
export function refreshPlayerPage() {
  if (game.user?.isGM !== false) return;
  const outpost = ["outrider-outpost", "outrider-outpost-dev"].map((id) => game.modules.get(id)).find((mod) => mod?.active);
  outpost?.api?.register(declaration());
}
