import { LABELS, MODULE_ID, OPPOSITE, OPTION, STATES, SUFFIX } from "../constants.js";
import { featureHooks } from "../feature-hooks.js";
import { getRule, getState } from "../state.js";
import { playAttack } from "./attacks.js";
import { applyBorders, reconcileScene } from "./borders.js";
import { offerRing, ringChanges } from "./ring.js";
import { syncWorldContent } from "./world-content.js";

/**
 * Attunement state, the cycle, token art, the actor portrait, the Token HUD button and the
 * public API. Ring colors (features/ring.js) ride along with the art: one token update carries both.
 *
 * Cycle:  unattuned -> graviton
 *         graviton/photon (1st click) -> the opposite attunement
 *         graviton/photon (2nd click) -> unattuned
 */

const hooks = featureHooks("attunement");

/** Target selection the module itself is currently applying, keyed by actor uuid. */
const pending = new Map();

function nextState(actor, current) {
  if (current === "unattuned") return "graviton";
  const swappedTo = actor.getFlag(MODULE_ID, "swappedTo");
  return swappedTo === current ? "unattuned" : OPPOSITE[current];
}

// Token art

const ART_FILE = /^(.*?)(?:-[12])?(\.[a-z0-9]+)$/i;

/** An art path without a trailing -1 or -2 before the extension. */
function unsuffixed(src) {
  const m = src?.match(ART_FILE);
  return m ? `${m[1]}${m[2]}` : null;
}

/**
 * The actor's own art as it was before this module's first swap, or null when that can no
 * longer be told.
 *
 * Each state's art is written to the prototype token, so the prototype stops being a record
 * of the original the moment an override lands on it. `flags.<id>.art` keeps the record:
 * `base` is the original, `last` is what the module wrote most recently. A prototype image
 * that is not `last` was put there by someone else and is the new original.
 *
 * Null is the legacy of 1.0.x, which kept no record: the prototype holds an attuned override
 * and nothing says what was there before. That is recorded too, as `base: null`, so a later
 * change to the overrides cannot pass the override off as the original. Setting the prototype
 * token image by hand (or an Unattuned override) ends it.
 */
function knownBase(actor) {
  const src = actor.prototypeToken?.texture?.src;
  const art = actor.getFlag(MODULE_ID, "art");
  if (art && art.last === src) return art.base ?? null;
  const images = actor.getFlag(MODULE_ID, "images") ?? {};
  if (!art && src && [images.graviton, images.photon].includes(src)) return null;
  return unsuffixed(src);
}

/** The base path the -1/-2 convention builds on. */
function baseArt(actor) {
  return knownBase(actor) ?? unsuffixed(actor.prototypeToken?.texture?.src ?? actor.img);
}

/** The path for a state. `override: false` passes over the actor's own path, for what a blank field would use. */
export function artFor(actor, state, { override = true } = {}) {
  const custom = override && actor.getFlag(MODULE_ID, "images")?.[state];
  if (custom) return custom;
  const base = baseArt(actor);
  return base ? base.replace(ART_FILE, `$1${SUFFIX[state]}$2`) : null;
}

/** Per-actor opt-outs: { token, portrait }, true to stay on the base art in every state. */
export function keepBase(actor) {
  const keep = actor.getFlag(MODULE_ID, "keepBase") ?? {};
  return { token: keep.token === true, portrait: keep.portrait === true };
}

// Actor portrait. Same convention as the token art, on `actor.img`: the base, `-1` for Graviton,
// `-2` for Photon (`Name-portrait.webp`, `Name-portrait-1.webp`, ...). `flags.<id>.portrait`
// keeps the record, as `art` does for tokens: `base` is the portrait before the module's first
// change, `last` what it wrote most recently. A portrait that is not `last` was set by someone
// else and is the new base, so the suffixes never stack.

/** The portrait the convention builds on, or null. */
function portraitBase(actor) {
  const img = actor._source?.img ?? actor.img;
  const record = actor.getFlag(MODULE_ID, "portrait");
  if (record && record.last === img) return record.base ?? null;
  return unsuffixed(img);
}

export function portraitFor(actor, state, { override = true } = {}) {
  const custom = override && actor.getFlag(MODULE_ID, "portraits")?.[state];
  if (custom) return custom;
  const base = portraitBase(actor);
  return base ? base.replace(ART_FILE, `$1${SUFFIX[state]}$2`) : null;
}

/** File checks, by path, for this page: a missing token art or portrait file leaves the current one in place. */
const found = new Map();

/**
 * Whether a file is there: one HEAD request per path per page load. A request that cannot be
 * made (another host that does not allow it) counts as found, so remote storage keeps working.
 */
export function fileExists(path) {
  if (!found.has(path)) {
    const url = /^(https?:|data:|blob:)/i.test(path) ? path : foundry.utils.getRoute(path);
    found.set(path, fetch(url, { method: "HEAD", cache: "no-store" }).then((response) => response.ok, () => true));
  }
  return found.get(path);
}

/** A token can be an image or a video. The types looked for when a state's file is not there in the base's own type. */
const VIDEO = /\.(webm|mp4|m4v|ogv)$/i;
const TYPES_BESIDE_VIDEO = [".webp", ".png", ".jpg"];
const TYPES_BESIDE_IMAGE = [".webm"];

/**
 * The token art to show for this state, or null when there is no such file. The states need not
 * all be of one type: beside a still `Name-token.webp`, `Name-token-1.webm` is found as well as
 * `Name-token-1.webp`, and the other way round. An override is taken as it is.
 */
export async function findTokenArt(actor, state, { override = true } = {}) {
  const src = artFor(actor, state, { override });
  if (!src || (await fileExists(src))) return src;
  if (override && actor.getFlag(MODULE_ID, "images")?.[state]) return null;
  for (const type of VIDEO.test(src) ? TYPES_BESIDE_VIDEO : TYPES_BESIDE_IMAGE) {
    const other = src.replace(/\.[a-z0-9]+$/i, type);
    if (await fileExists(other)) return other;
  }
  return null;
}

/** The portrait to write for this state, or null to leave `actor.img` alone. */
async function portraitChange(actor, state) {
  if (actor.isToken || !actor.isOwner || !game.settings.get(MODULE_ID, "portraitArt")) return null;
  const keep = keepBase(actor).portrait;
  const want = portraitFor(actor, keep ? "unattuned" : state);
  const img = actor._source?.img ?? actor.img;
  if (!want || want === img || !(await fileExists(want))) return null;
  return { img: want, [`flags.${MODULE_ID}.portrait`]: { base: portraitBase(actor), last: want } };
}

/**
 * Token art and, with the option on, token ring colors for this state (one update per token),
 * then the prototype token and the portrait (one actor update). With token art swaps off in the
 * world, the art is left as it is; with the actor's "keep base art" set, it goes to the base.
 */
async function applyLook(actor, state) {
  const base = knownBase(actor);
  const swapTokens = game.settings.get(MODULE_ID, "tokenArt");
  // A file that is not there would leave the token on Foundry's fallback image: keep the current art.
  const src = swapTokens ? await findTokenArt(actor, keepBase(actor).token ? "unattuned" : state) : null;
  const changesFor = (token) => {
    const changes = ringChanges(token, actor, state);
    if (src && token._source.texture.src !== src) changes["texture.src"] = src;
    return changes;
  };

  // Unlinked (synthetic) token actor: only its own token changes.
  if (actor.isToken) {
    const changes = changesFor(actor.token);
    if (!foundry.utils.isEmpty(changes)) await actor.token.update(changes);
    return;
  }

  const allScenes = game.settings.get(MODULE_ID, "allScenes");
  const scenes = allScenes ? game.scenes : [canvas.scene].filter(Boolean);
  for (const scene of scenes) {
    const updates = scene.tokens
      .filter((t) => t.actorLink && t.actorId === actor.id && t.canUserModify(game.user, "update"))
      .map((t) => ({ _id: t.id, ...changesFor(t) }))
      .filter((update) => Object.keys(update).length > 1);
    if (!updates.length) continue;
    try {
      await scene.updateEmbeddedDocuments("Token", updates);
    } catch (err) {
      console.warn(`${MODULE_ID} | Could not update tokens in scene "${scene.name}"`, err);
    }
  }

  // Prototype last: the system may propagate it to canvas tokens on its own. The record of
  // the original art goes in with the same write, and the portrait with it.
  const update = (await portraitChange(actor, state)) ?? {};
  if (src && actor.prototypeToken.texture.src !== src && actor.isOwner) {
    Object.assign(update, { "prototypeToken.texture.src": src, [`flags.${MODULE_ID}.art`]: { base, last: src } });
  }
  if (!foundry.utils.isEmpty(update)) await actor.update(update);
}

// Public API

function resolveActor(actor) {
  if (typeof actor === "string") actor = fromUuidSync(actor) ?? game.actors.get(actor) ?? game.actors.getName(actor);
  return actor ?? canvas.tokens?.controlled[0]?.actor ?? game.user.character ?? null;
}

/** Set a specific attunement: "unattuned" | "graviton" | "photon". */
export async function setAttunement(actorLike, state, { fromCycle = false } = {}) {
  const actor = resolveActor(actorLike);
  const rule = getRule(actor);
  if (!rule) return ui.notifications.warn(`${actor?.name ?? "No actor"} has no Stellar Attunement.`);
  if (!STATES.includes(state)) throw new Error(`${MODULE_ID} | Unknown attunement "${state}"`);

  const prev = getState(actor);
  pending.set(actor.uuid, state);
  try {
    await actor.toggleRollOption("all", OPTION, rule.item.id, true, state);
  } finally {
    pending.delete(actor.uuid);
  }

  // Track the swap so the next click drops to unattuned.
  const swapped = fromCycle && prev && prev !== "unattuned" && state === OPPOSITE[prev];
  if (swapped) await actor.setFlag(MODULE_ID, "swappedTo", state);
  else if (actor.getFlag(MODULE_ID, "swappedTo")) await actor.unsetFlag(MODULE_ID, "swappedTo");

  await applyLook(actor, state);
  await applyBorders(actor, state);
  offerRing(actor, state);
  if (game.settings.get(MODULE_ID, "notify")) ui.notifications.info(`${actor.name}: ${LABELS[state]}`);
  return state;
}

/** Advance the cycle. Returns the new state. */
export async function cycle(actorLike) {
  const actor = resolveActor(actorLike);
  if (!actor) return ui.notifications.warn("Select a token or assign a character first.");
  const current = getState(actor);
  if (!current) return ui.notifications.warn(`${actor.name} has no Stellar Attunement.`);
  return setAttunement(actor, nextState(actor, current), { fromCycle: true });
}

/** An actor's own art choices: `{ token, portrait, keep }`, blank where the convention is used. */
export function storedArt(actor) {
  const paths = (flag) => Object.fromEntries(STATES.map((state) => [state, actor.getFlag(MODULE_ID, flag)?.[state] ?? ""]));
  return { token: paths("images"), portrait: paths("portraits"), keep: keepBase(actor) };
}

/** Stores an actor's art choices, in the shape of `storedArt`, and shows them at once. */
export async function saveArt(actor, { token, portrait, keep }) {
  // setFlag merges into the stored object, so a blanked field would keep its old value.
  // Clear the whole flag first, then write what is left.
  for (const [flag, values] of [["images", token], ["portraits", portrait]]) {
    const cleaned = Object.fromEntries(Object.entries(values).filter(([, v]) => v));
    if (actor.getFlag(MODULE_ID, flag)) await actor.unsetFlag(MODULE_ID, flag);
    if (Object.keys(cleaned).length) await actor.setFlag(MODULE_ID, flag, cleaned);
  }
  if (keep.token || keep.portrait || actor.getFlag(MODULE_ID, "keepBase")) await actor.setFlag(MODULE_ID, "keepBase", keep);
  const state = getState(actor);
  if (state) await applyLook(actor, state);
}

/** Per-actor art: overrides for token art and portrait (for art that does not follow the -1/-2 convention), and the opt-outs. */
export async function configure(actorLike) {
  const actor = resolveActor(actorLike);
  if (!actor) return ui.notifications.warn("Select a token or assign a character first.");
  const tokens = actor.getFlag(MODULE_ID, "images") ?? {};
  const portraits = actor.getFlag(MODULE_ID, "portraits") ?? {};
  const keep = keepBase(actor);
  const portraitsOn = game.settings.get(MODULE_ID, "portraitArt");
  // Paths come from actor flags and file names: escaped before they go into markup.
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const field = (kind, s, value, placeholder) => `
        <input type="text" name="${kind}.${s}" value="${esc(value)}" placeholder="${esc(placeholder)}" aria-label="${kind === "token" ? "Token" : "Portrait"}: ${LABELS[s]}">
        <button type="button" class="osa-browse" data-target="${kind}.${s}" aria-label="Browse"><i class="fa-solid fa-file-import"></i></button>`;
  const tokenArt = Object.fromEntries(await Promise.all(STATES.map(async (s) => [s, tokens[s] ?? (await findTokenArt(actor, s)) ?? artFor(actor, s)])));
  const rows = STATES.map((s) => `
    <div class="form-group">
      <label>${LABELS[s]}</label>
      <div class="form-fields">${field("token", s, tokens[s], tokenArt[s])}${field("portrait", s, portraits[s], portraitFor(actor, s))}</div>
    </div>`).join("");
  const box = (name, label, checked) => `<label class="checkbox"><input type="checkbox" name="keep.${name}"${checked ? " checked" : ""}> ${label}</label>`;
  const notes = [
    game.settings.get(MODULE_ID, "tokenArt") ? null : "Token art swaps are off in this world.",
    portraitsOn ? null : "Portrait swaps are off in this world: the portrait fields are kept for when they are turned on.",
  ].filter(Boolean).map((note) => `<p class="hint">${note}</p>`).join("");

  const result = await foundry.applications.api.DialogV2.prompt({
    window: { title: `Stellar Attunement Art - ${actor.name}` },
    classes: ["osa-art"],
    position: { width: 640 },
    content: `<p class="hint">Token art on the left, portrait on the right. Leave blank to use the default: base art, <code>-1</code> for Graviton, <code>-2</code> for Photon. A portrait file that does not exist is not used.</p>${notes}
    <div class="form-group osa-art-head"><label></label><div class="form-fields"><span>Token</span><span>Portrait</span></div></div>
    ${rows}
    <div class="form-group">
      <label>Keep base art</label>
      <div class="form-fields">${box("token", "Token", keep.token)}${box("portrait", "Portrait", keep.portrait)}</div>
      <p class="hint">Stay on the base art in every state. The overrides above are kept, not used.</p>
    </div>`,
    ok: {
      label: "Save",
      callback: (_e, button) => {
        const read = (kind) => Object.fromEntries(STATES.map((s) => [s, button.form.elements[`${kind}.${s}`].value.trim()]));
        return { token: read("token"), portrait: read("portrait"), keep: { token: button.form.elements["keep.token"].checked, portrait: button.form.elements["keep.portrait"].checked } };
      },
    },
    render: (_e, dialog) => {
      dialog.element.querySelectorAll(".osa-browse").forEach((btn) =>
        btn.addEventListener("click", () => {
          const input = dialog.element.querySelector(`input[name="${btn.dataset.target}"]`);
          new foundry.applications.apps.FilePicker.implementation({
            type: btn.dataset.target.startsWith("token.") ? "imagevideo" : "image", // a portrait cannot be a video
            current: input.value || input.placeholder,
            callback: (path) => (input.value = path),
          }).render(true);
        }));
    },
    rejectClose: false,
  });
  if (result) await saveArt(actor, result);
}

/** `game.modules.get(id).api`: the entry points macros and other modules call. */
function installApi() {
  const module = game.modules.get(MODULE_ID);
  module.api = { ...module.api, cycle, setAttunement, configure, getState: (a) => getState(resolveActor(a)), artFor, portraitFor, reconcileScene, playAttack, syncWorldContent };
}

export const attunement = {
  id: "attunement",
  label: "Attunement",
  hint: "Cycling the attunement, the token art and portrait that follow it, and the Token HUD button.",
  settings: {
    tokenArt: {
      name: "Swap token art",
      hint: "Change the token art with the attunement (base, -1, -2, or the actor's overrides). Off: token art is left as it is. An actor can also keep its base token art (right-click the Token HUD button).",
      scope: "world", type: Boolean, default: true,
    },
    portraitArt: {
      name: "Swap the actor portrait",
      hint: "Change the actor's portrait with the attunement, by the same convention (portrait.webp, portrait-1.webp, portrait-2.webp) or the actor's overrides. A file that does not exist is not used. Unattuned puts the base back. An actor can also keep its base portrait.",
      scope: "world", type: Boolean, default: false,
    },
    allScenes: {
      name: "Update tokens in all scenes",
      hint: "Swap art (and ring colors, when that option is on) on linked tokens in every scene, not just the one in view.",
      scope: "world", type: Boolean, default: true,
    },
    tokenHud: {
      name: "Token HUD button",
      hint: "Show a Stellar Attunement cycle button on the Token HUD for Solarians.",
      scope: "client", type: Boolean, default: true,
    },
    notify: {
      name: "Show notification",
      hint: "Pop a notification when attunement changes via the macro or HUD.",
      scope: "client", type: Boolean, default: false,
    },
  },
  init() {
    hooks.clear();

    // Attunement changed some other way (sheet, pf2e-hud, etc.): sync art and ring, reset swap tracking.
    hooks.on("updateItem", async (item, changes, _opts, userId) => {
      if (userId !== game.user.id || !changes.system?.rules) return;
      const actor = item.actor;
      if (!actor || getRule(actor)?.item?.id !== item.id) return;
      if (pending.has(actor.uuid)) return; // our own change; setAttunement handles it
      const state = getState(actor);
      if (!state) return;
      if (actor.getFlag(MODULE_ID, "swappedTo")) await actor.unsetFlag(MODULE_ID, "swappedTo");
      await applyLook(actor, state);
      await applyBorders(actor, state);
      offerRing(actor, state);
    });

    hooks.on("renderTokenHUD", (hud, html) => {
      if (!game.settings.get(MODULE_ID, "tokenHud")) return;
      const actor = hud.document?.actor;
      const state = getState(actor);
      if (!state || !actor.isOwner) return;
      const root = html instanceof HTMLElement ? html : html[0];
      const col = root.querySelector(".col.right");
      if (!col) return;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.classList.add("control-icon", "osa-hud", `osa-${state}`);
      btn.dataset.tooltip = `Stellar Attunement: ${LABELS[state]}<br><em>Click: cycle · Right-click: configure art</em>`;
      btn.innerHTML = `<i class="fa-solid ${state === "photon" ? "fa-sun" : state === "graviton" ? "fa-circle-dot" : "fa-circle"}"></i>`;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // v14 closes the HUD when the texture swap finishes animating. Reopen it for rapid clicks.
        const token = hud.object;
        const id = Hooks.once("closeTokenHUD", () => setTimeout(() => {
          if (token && !token.destroyed && token.scene === canvas.scene) canvas.hud.token.bind(token);
        }, 0));
        setTimeout(() => Hooks.off("closeTokenHUD", id), 3000);
        await cycle(actor);
      });
      btn.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        configure(actor);
      });
      col.append(btn);
    });

    // An init that runs in a page that is already up (a dev reload) has missed ready: point
    // the API at this evaluation's functions now. Never true on a normal load.
    if (game.ready) installApi();
  },
  /** The API appears on ready, first thing, as it always has. */
  ready() {
    installApi();
  },
};
