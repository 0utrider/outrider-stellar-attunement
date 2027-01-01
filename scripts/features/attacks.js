import { LABELS, MODULE_ID, OPTION, STATES } from "../constants.js";
import { effectValue, playerFor } from "../effect-choices.js";
import { featureHooks } from "../feature-hooks.js";
import { paletteFor } from "../drawn/palette.js";
import { isSeen, playDrawn, spotOf } from "../drawn/stage.js";
import { VARIANTS } from "../drawn/engine.js";
import { STRIKE, isDrawn, weaponOptions, weaponStyle } from "../drawn/values.js";
import { animationModulesActive, byPack, clipExists, clipsPending } from "../sequencer.js";
import { seesHere } from "../screen.js";
import { getState } from "../state.js";
import { systemFlags } from "../system.js";

/**
 * Attack animations. Solarian strikes are synthetic weapons (from Strike rule elements), so
 * Automated Animations can't attach to them. Instead we watch attack-roll chat cards.
 *
 * An attack setting names either the effect the module draws itself or a JB2A clip. Every client plays
 * either one for itself, from the card, so that only those who can read the roll and see both tokens get it.
 *
 * Which animation plays comes through effectValue (scripts/effect-choices.js). An attack
 * follows the Solarian's player, as its border and ring do (`playerFor`), whoever rolled it, so
 * a GM rolling for a player's character plays that player's choices. An actor with no single
 * player follows whoever rolled.
 */

/**
 * The default animation for each attack and attunement, and under `free` the nearest entry
 * the free JB2A pack has for the ones it lacks. Solar Flare's Photon beam is in both packs.
 */
const ATTACKS = {
  "solar-weapon": {
    label: "Solar Weapon", effect: "weapon", options: weaponOptions,
    graviton: "jb2a.energy_strands.range.multiple.dark_purple.01",
    photon: "jb2a.scorching_ray.02.orange",
    free: { graviton: "jb2a.energy_strands.range.multiple.purple.01", photon: "jb2a.scorching_ray.01.orange" },
  },
  "solar-flare": {
    label: "Solar Flare", effect: "flare", options: [[STRIKE, "Solar Flare"]],
    graviton: "jb2a.fireball.beam.dark_purple",
    photon: "jb2a.fireball.beam.orange",
    free: { graviton: "jb2a.eldritch_blast.purple", photon: "jb2a.fireball.beam.orange" },
  },
};

const hooks = featureHooks("attacks");

const DAMAGE_TYPE = "item:damage:type:";

/** The same variant of an attack on every screen: worked out from the card's id. */
const variantOf = (id) => [...String(id)].reduce((sum, char) => sum + char.charCodeAt(0), 0) % VARIANTS;

function attackFromMessage(message) {
  const ctx = systemFlags(message)?.context;
  if (ctx?.type !== "attack-roll") return null;
  const opts = new Set(ctx.options ?? []);
  // By slug first. A strike that is one of these under another slug carries its tag
  // (Twin Weapons: slug "twin-solar-weapon", tag "solar-weapon").
  const slug = Object.keys(ATTACKS).find((k) => opts.has(`item:slug:${k}`))
    ?? Object.keys(ATTACKS).find((k) => opts.has(`item:tag:${k}`));
  if (!slug) return null;
  // Attunement as of the roll; fall back to the live state.
  const state = STATES.find((s) => opts.has(`${OPTION}:${s}`)) ?? getState(message.actor);
  // The type picked when the Solar Weapon was formed, or the one a versatile weapon was switched to for this strike.
  const damageType = [...opts].find((option) => option.startsWith(DAMAGE_TYPE))?.slice(DAMAGE_TYPE.length);
  return { slug, state, ctx, damageType };
}

/** The token a message is about, on the viewed scene. */
export function sourceTokenFor(message) {
  const id = message.speaker?.token;
  return (id && canvas.tokens.get(id)) || message.actor?.getActiveTokens?.(true)[0] || null;
}

function targetTokenFor(message, ctx) {
  const uuid = ctx.target?.token;
  const doc = uuid ? fromUuidSync(uuid) : null;
  if (doc?.parent === canvas.scene && doc.object) return doc.object;
  return message.author?.targets?.first() ?? null;
}

/** Resolves when Dice So Nice has finished this message's roll here, so that an effect does not give away the result. */
export function afterDice(message) {
  if (!game.modules.get("dice-so-nice")?.active || !game.dice3d) return Promise.resolve();
  const done = Promise.resolve(game.dice3d.waitFor3DAnimationByMessageID(message.id)).catch(() => {});
  return Promise.race([done, new Promise((resolve) => setTimeout(resolve, 10_000))]);
}

/** Plays the animation of an attack card, on this client only. */
export async function playAttack(message) {
  if (!game.settings.get(MODULE_ID, "attacks") || !seesHere("attacks")) return;
  const hit = attackFromMessage(message);
  if (!hit?.state || hit.state === "unattuned") return;
  const user = playerFor(message.actor) ?? message.author;
  const value = String(effectValue(`attack.${hit.slug}.${hit.state}`, user, (own) => isDrawn(own) || clipsPending() || clipExists(own)) ?? "").trim();
  if (!value || (!isDrawn(value) && clipsPending())) return;

  const source = sourceTokenFor(message);
  const target = targetTokenFor(message, hit.ctx);
  if (!source || !target || source === target) return;
  const { outcome } = hit.ctx;
  const missed = ["failure", "criticalFailure"].includes(outcome);

  // It shows hit or miss, so only to those who can read the roll (a private roll is still "visible" to everyone,
  // as question marks), and never a token they cannot see.
  if (!message.isContentVisible || !isSeen(source) || !isSeen(target)) return;

  if (clipExists(value)) {
    await new Sequence({ moduleName: MODULE_ID })
      .effect()
        .file(value)
        .atLocation(source)
        .stretchTo(target)
        .missed(missed)
        .locally()
      .play();
    return;
  }
  // Ours, or a clip that cannot be played here.
  await playDrawn(ATTACKS[hit.slug].effect, paletteFor(user), hit.state, { from: spotOf(source), to: spotOf(target), miss: missed, crit: outcome === "criticalSuccess", style: weaponStyle(value, hit.damageType), variant: variantOf(message.id) });
}

/** One value per attack and attunement, after the on/off switch. One heading per attack. */
const groups = {};
const settings = {
  attacks: {
    name: "Attack animations",
    hint: "Play an effect when Solar Weapon or Solar Flare is rolled at a target while attuned. Misses go wide.",
    scope: "world", type: Boolean, default: true,
  },
};
for (const [slug, cfg] of Object.entries(ATTACKS)) {
  groups[slug] = { label: cfg.label, keys: [] };
  for (const state of ["graviton", "photon"]) {
    groups[slug].keys.push(`attack.${slug}.${state}`);
    settings[`attack.${slug}.${state}`] = {
      name: `${cfg.label} - ${LABELS[state]}`,
      hint: `${slug === "solar-weapon" ? "Auto follows the damage type picked when the Solar Weapon was formed: slashing cuts, bludgeoning slams, piercing thrusts. Each look has three variants, played at random. Or " : "The module's own effect, or "}a ranged JB2A clip: pick "JB2A clip" in the list, then browse for one. Clips need Sequencer and JB2A.`,
      picker: "ranged", drawn: { state, effect: cfg.effect, options: cfg.options, clip: byPack(cfg[state], cfg.free[state]), clips: [cfg[state], cfg.free[state]] },
      player: true, scope: "world", type: String, default: () => (animationModulesActive() ? byPack(cfg[state], cfg.free[state])() : STRIKE),
    };
  }
}

export const attacks = {
  id: "attacks",
  label: "Attack animations",
  hint: "Solar Weapon and Solar Flare attack rolls play an effect. The module draws its own. With Sequencer and JB2A you can pick a clip instead. These settings are for the whole table. To hide effects only for yourself, use the page Your screen.",
  groups,
  settings,
  init() {
    hooks.clear();

    hooks.on("createChatMessage", (message) => {
      if (!message.isContentVisible || !attackFromMessage(message)) return;
      afterDice(message).then(() => playAttack(message)).catch((err) => console.warn(`${MODULE_ID} | Attack animation failed`, err));
    });
  },
};
