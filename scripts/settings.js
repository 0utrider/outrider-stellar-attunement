import { MODULE_ID } from "./constants.js";
import { activeFeatures } from "./features/index.js";
import { featureSettings } from "./feature-settings.js";

export function registerSettings() {
  game.settings.register(MODULE_ID, "syncedVersion", {
    scope: "world",
    config: false,
    type: String,
    default: "",
  });

  // How much of the 1.2 upgrade this world has had (features/whats-new.js).
  game.settings.register(MODULE_ID, "whatsNew", { scope: "world", config: false, type: Number, default: 0 });

  // Replaced by the page "Your screen", which carries an old value over (features/screen.js).
  game.settings.register(MODULE_ID, "drawn.mode", { scope: "client", config: false, type: String, default: "animated" });

  // Each feature declares its own settings as `settings: { key: data }`, and is one page
  // in the Outpost Panel (settings-declaration.js), in registry order.
  for (const feature of activeFeatures()) {
    const settings = featureSettings(feature.id);
    for (const [key, data] of Object.entries(feature.settings ?? {})) settings.register(key, data);
  }
}
