import { attunement } from "./attunement.js";
import { actionWatcher } from "./action-watcher.js";
import { drawnEffects } from "./drawn.js";
import { borders } from "./borders.js";
import { ring } from "./ring.js";
import { attacks } from "./attacks.js";
import { light } from "./light.js";
import { screen } from "./screen.js";
import { playerEffects } from "./player-effects.js";
import { combatEnd } from "./combat-end.js";
import { whatsNew } from "./whats-new.js";
import { worldContent } from "./world-content.js";

/**
 * Feature registry. Order here is hook order, `ready` order and the order of the settings pages.
 *
 * A feature is { id, label?, hint?, groups?, settings?, init, ready? }. The page of `screen` is put first
 * (scripts/settings-declaration.js).
 *
 * - `settings` maps a setting key to its game.settings.register data. scripts/settings.js
 *   registers them, and scripts/settings-declaration.js makes one page per feature of them,
 *   named by `label` and `hint`, in this order.
 * - `groups` maps a group id to { label, keys }: those settings sit under a heading of
 *   their own on the feature's page.
 * - `init` runs once, in the init hook, and registers the feature's hooks through
 *   featureHooks (scripts/feature-hooks.js). It starts with `hooks.clear()`, so running it a
 *   second time in the same page does not register anything twice.
 * - `ready` runs in the ready hook, in this order, each awaited before the next.
 *   `attunement` is first because its `ready` puts the public API in place.
 */
export const FEATURES = [attunement, actionWatcher, drawnEffects, borders, light, ring, attacks, screen, playerEffects, combatEnd, whatsNew, worldContent];

/** The features that run in this world, in registry order. Read at init or later, not at import. */
export const activeFeatures = () => FEATURES;
