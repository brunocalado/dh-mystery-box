/*!
 * Daggerheart: 🎁 Mystery Box
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

/**
 * The module's canonical identifier — mirrors the `id` field in module.json.
 * Import this constant everywhere the module ID is needed instead of
 * writing the string literal, so a future rename is a single-file change.
 */
export const MODULE_ID = "dh-mystery-box";

/** Socket channel of the module; the name is imposed by Foundry. */
export const SOCKET_EVENT = `module.${MODULE_ID}`;

/** Rarity tiers, from lowest to highest. */
export const RARITIES = ["common", "uncommon", "rare", "legendary"];

/** Foundry's own core icons, so the module ships no bundled art. The GM can set others. */
export const DEFAULT_RARITY_ICONS = {
  common: "icons/containers/chest/chest-simple-box-brown.webp",
  uncommon: "icons/containers/chest/chest-reinforced-steel-green.webp",
  rare: "icons/containers/chest/chest-simple-box-blue.webp",
  legendary: "icons/containers/chest/chest-simple-box-gold-brown.webp"
};

/** Item types a box can hold. */
export const BOX_ITEM_TYPES = new Set(["weapon", "armor", "loot", "consumable", "feature"]);

/** Id of Daggerheart: Nice Sheets, whose sheet our windows match when a player uses it. */
export const NICE_SHEETS_ID = "dh-nice-sheets";

/** Id of Unidentified, whose masks our windows and chat message respect. */
export const UNIDENTIFIED_ID = "dh-unidentified";
