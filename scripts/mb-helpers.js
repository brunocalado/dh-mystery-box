/*!
 * Daggerheart: 🎁 Mystery Box
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { DEFAULT_RARITY_ICONS, MODULE_ID, NICE_SHEETS_ID, UNIDENTIFIED_ID } from "./constants.js";

/**
 * Logs a debug message if debugLogs setting is enabled.
 * @param {string} type - Console method type: "log" | "group" | "groupEnd" | "table" | "warn"
 * @param {...*} args - Arguments to pass to the console method
 */
export function debugLog(type, ...args) {
  const debugLogs = game.settings.get(MODULE_ID, "debugLogs");
  if (!debugLogs) return;

  switch (type) {
    case "group":
      console.group(...args);
      break;
    case "groupEnd":
      console.groupEnd();
      break;
    case "table":
      console.table(...args);
      break;
    case "warn":
      console.warn(...args);
      break;
    default:
      console.log(...args);
  }
}

/**
 * Computes the probability (as a formatted percentage string) that an item
 * will be selected in a weighted raffle draw.
 * Formula: min(1, (itemWeight / totalWeight) * draws) * 100
 * @param {number} itemChance - The weight of this item.
 * @param {Array<{chance: number}>} items - All items in the box.
 * @param {number} raffleCount - Number of items to be drawn.
 * @returns {string} Formatted probability, e.g. "12.50%"
 */
export function computeRaffleProbability(itemChance, items, raffleCount) {
  const totalWeight = items.reduce((sum, i) => sum + (i?.chance || 0), 0);
  if (totalWeight === 0) return "0.00%";
  const prob = Math.min(1, (itemChance / totalWeight) * raffleCount) * 100;
  return `${prob.toFixed(2)}%`;
}

Handlebars.registerHelper("raffleProbability", function(itemChance, items, raffleCount) {
  return computeRaffleProbability(itemChance, items, raffleCount);
});

/**
 * Resolves the rarity icon path from settings, falling back to Foundry's core icon.
 * Allows GMs to override icons without touching module code.
 * @param {string} rarity - The rarity tier (common, uncommon, rare, legendary).
 * @returns {string} The configured or default icon path.
 */
export function getRarityIcon(rarity) {
  const key = `icon${rarity.charAt(0).toUpperCase()}${rarity.slice(1)}`;
  return game.settings.get(MODULE_ID, key) || DEFAULT_RARITY_ICONS[rarity];
}

/**
 * The world item of a box, found by flag so a rename doesn't break the link.
 * @param {string} boxId - The box's id in the `boxes` setting.
 * @returns {Item|undefined}
 */
export function findBoxItem(boxId) {
  return game.items.find(i => i.type === "loot" && i.getFlag(MODULE_ID, "boxId") === boxId);
}

/**
 * Whether the Unidentified module hides this item. That module refuses any change a player makes
 * to such an item, and any use of it.
 * @param {object} item - Plain item data or an Item document; only `.flags` is read.
 * @returns {boolean}
 */
export function isMasked(item) {
  const unidentified = game.modules.get(UNIDENTIFIED_ID);
  return !!unidentified?.active && unidentified.api.isUnidentified(item);
}

/**
 * Whether Unidentified hides this item from the current user. GMs always see the real item.
 * @param {object} item - Plain item data or an Item document; only `.flags` is read.
 * @returns {boolean}
 */
export function isMaskedForUser(item) {
  return !game.user.isGM && isMasked(item);
}

/**
 * Returns the name/img that should be shown for `item`: Unidentified's mask when it hides the
 * item, the real values otherwise.
 * @param {object} item - Plain item data or an Item document; only `.name`,
 *   `.img` and `.flags` are read.
 * @param {{revealReal?: boolean}} [options] - Pass `revealReal: true` for an
 *   audience that should always see the real identity (mirrors Unidentified's
 *   own "GM always sees the truth" rule).
 * @returns {{name: string, img: string}}
 */
export function getDisplayIdentity(item, { revealReal = false } = {}) {
  if (revealReal || !isMasked(item)) return { name: item.name, img: item.img };
  const { api } = game.modules.get(UNIDENTIFIED_ID);
  return { name: api.getDisplayName(item), img: api.getDisplayImg(item) };
}

/**
 * Whether the actor is shown with the Daggerheart: Nice Sheets character sheet. Reads the
 * resolved sheet's classes rather than its class name, which a build step could rename.
 * `actor.sheet` builds the sheet instance if none exists yet; it does not render it.
 * There is no setting for the Nice style on purpose: the player already chose it by picking
 * the sheet.
 * @param {Actor|null} [actor=game.user.character]
 * @returns {boolean}
 */
export function usesNiceSheets(actor = game.user.character) {
  if (!actor || !game.modules.get(NICE_SHEETS_ID)?.active) return false;
  return actor.sheet?.options.classes.includes(NICE_SHEETS_ID) ?? false;
}
