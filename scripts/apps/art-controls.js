import { LABELS, STATES } from "../constants.js";
import { artFor, fileExists, findTokenArt, keepBase, portraitFor, storedArt } from "../features/attunement.js";
import { getRule, getState } from "../state.js";

/**
 * The page "Token and portrait art" in the Outpost Panel: every Solarian this user may edit, each
 * with a token and a portrait field per attunement and a small preview of what will show. A
 * player sees their own characters opened up, a GM a list of all of them to open one by one.
 *
 * It is one `custom` field. Its value holds only what was edited and is not saved yet, by actor
 * id: `{ [id]: { token, portrait, keep } }`, so a stored value is always `{}`. Someone else's
 * change to another character is never written over with what this page showed earlier.
 */

const VIDEO = /\.(webm|mp4|m4v|ogv)$/i;
const KINDS = { token: "Token", portrait: "Portrait" };

/** The entries opened, by actor id, for this page load: the panel redraws the field often. */
const opened = new Map();

/** The Solarians this user may edit, by name. */
export const solarians = () => game.actors.filter((actor) => actor.isOwner && getRule(actor)).sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function make(tag, props = {}, ...children) {
  const { dataset, ...rest } = props;
  const el = Object.assign(document.createElement(tag), rest);
  Object.assign(el.dataset, dataset);
  el.append(...children);
  return el;
}

const icon = (name) => make("i", { className: name, inert: true });

/** The players who own an actor, for the GM's list. */
const playersOf = (actor) => game.users.filter((user) => !user.isGM && actor.testUserPermission(user, "OWNER")).map((user) => user.name);

/** What a state shows with these unsaved choices, or null when there is no file for it. */
async function shownArt(actor, kind, state, entry) {
  const from = entry.keep[kind] ? "unattuned" : state;
  const override = entry[kind][from];
  if (override) return (await fileExists(override)) ? override : null;
  if (kind === "token") return findTokenArt(actor, from, { override: false });
  const path = portraitFor(actor, from, { override: false });
  return path && (await fileExists(path)) ? path : null;
}

function picture(path, label) {
  const src = foundry.utils.getRoute(path);
  if (VIDEO.test(path)) return make("video", { src, autoplay: true, loop: true, muted: true, playsInline: true, ariaLabel: label });
  return make("img", { src, alt: label });
}

/** One state's preview, path and buttons. `changed` runs after an edit. */
function slot(actor, kind, state, entry, { disabled, changed, redraws }) {
  const label = `${KINDS[kind]}, ${LABELS[state]}`;
  const preview = make("div", { className: "osa-art-preview" });
  let turn = 0;
  const redraw = async () => {
    const mine = ++turn;
    const path = await shownArt(actor, kind, state, entry);
    if (mine !== turn) return; // a later edit is already being drawn
    preview.replaceChildren(path ? picture(path, label) : make("span", { textContent: entry[kind][state] ? "File not found" : "No file" }));
    // The file found can be of another type than the base art: name that one in the empty field.
    const own = kind === "token" ? await findTokenArt(actor, state, { override: false }) : null;
    if (own) input.placeholder = own.split("/").pop();
  };
  redraws.push(redraw);

  const usual = (kind === "token" ? artFor : portraitFor)(actor, state, { override: false }) ?? "";
  const input = make("input", { type: "text", value: entry[kind][state], placeholder: usual.split("/").pop(), spellcheck: false, disabled, ariaLabel: label });
  const store = (path) => {
    entry[kind][state] = path.trim();
    changed();
  };
  input.addEventListener("change", () => store(input.value));

  const buttons = [];
  if (game.user.can("FILES_BROWSE")) {
    const browse = make("button", { type: "button", className: "osa-icon", disabled, ariaLabel: `Browse: ${label}`, dataset: { tooltip: "Browse files" } }, icon("fa-solid fa-file-import"));
    browse.addEventListener("click", () => {
      new foundry.applications.apps.FilePicker.implementation({
        type: kind === "token" ? "imagevideo" : "image", // a portrait cannot be a video
        current: input.value || usual,
        callback: (path) => {
          input.value = path;
          store(path);
        },
      }).render({ force: true });
    });
    buttons.push(browse);
  }
  return make("div", { className: "osa-art-slot" }, preview, make("div", { className: "osa-control" }, input, ...buttons));
}

/** Everything about one character's art. */
function editor(actor, entry, { disabled, changed }) {
  const redraws = [];
  const redraw = () => redraws.forEach((fn) => fn());
  const edited = () => {
    changed();
    redraw();
  };
  const grid = make("div", { className: "osa-art-grid" }, make("span"), ...STATES.map((state) => make("strong", { textContent: LABELS[state] })));
  for (const kind of Object.keys(KINDS)) {
    const keep = make("input", { type: "checkbox", checked: entry.keep[kind], disabled });
    keep.addEventListener("change", () => {
      entry.keep[kind] = keep.checked;
      edited();
    });
    const head = make("div", { className: "osa-art-kind" }, make("strong", { textContent: KINDS[kind] }),
      make("label", { dataset: { tooltip: "Stay on the Unattuned art in every state" } }, keep, " Keep base art"));
    grid.append(head, ...STATES.map((state) => slot(actor, kind, state, entry, { disabled, changed: edited, redraws })));
  }
  return { grid, redraw };
}

/** The whole field. */
export const artControl = () => (box, { value, set, disabled }) => {
  const actors = solarians();
  if (!actors.length) {
    box.append(make("p", { className: "hint", textContent: game.user.isGM ? "No character in this world has Stellar Attunement." : "You do not own a character with Stellar Attunement." }));
    return;
  }
  const edits = value ?? {};
  for (const actor of actors) {
    const stored = storedArt(actor);
    const entry = foundry.utils.deepClone(edits[actor.id] ?? stored);
    const changed = () => {
      if (same(entry, storedArt(actor))) delete edits[actor.id];
      else edits[actor.id] = foundry.utils.deepClone(entry);
      details.classList.toggle("is-edited", actor.id in edits);
      set(edits);
    };

    const players = game.user.isGM ? playersOf(actor) : [];
    const thumb = make("img", { src: foundry.utils.getRoute(actor.img), alt: "" });
    const about = [players.join(", "), LABELS[getState(actor)]].filter(Boolean).join(" - ");
    const details = make("details", { className: "osa-art-actor", open: opened.get(actor.id) ?? !game.user.isGM },
      make("summary", {}, thumb, make("strong", { textContent: actor.name }), make("span", { textContent: about })));
    details.classList.toggle("is-edited", actor.id in edits);

    // Previews are loaded when an entry is opened: a GM's list can be long.
    let body = null;
    const fill = () => {
      if (body || !details.open) return;
      body = editor(actor, entry, { disabled, changed });
      details.append(body.grid);
      body.redraw();
    };
    details.addEventListener("toggle", () => {
      opened.set(actor.id, details.open);
      fill();
    });
    fill();
    box.append(details);
  }
  if (!game.user.can("FILES_BROWSE")) box.append(make("p", { className: "hint", textContent: "Your GM has not given you permission to browse files. You can still type a path." }));
};
