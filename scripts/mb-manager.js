/*!
 * Daggerheart: 🎁 Mystery Box
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MysteryBoxEditor } from "./mb-editor.js";
import { MODULE_ID } from "./constants.js";

// Mirrors the settings registered in main.js — used only as a fallback if a setting is unset.
const DEFAULT_RARITY_ICONS = {
  common: "icons/containers/chest/chest-simple-box-brown.webp",
  uncommon: "icons/containers/chest/chest-reinforced-steel-green.webp",
  rare: "icons/containers/chest/chest-simple-box-blue.webp",
  legendary: "icons/containers/chest/chest-simple-box-gold-brown.webp"
};

/**
 * Resolves the rarity icon path from settings, falling back to Foundry's core icon.
 * Allows GMs to override icons without touching module code.
 * @param {string} rarity - The rarity tier (common, uncommon, rare, legendary).
 * @returns {string} The configured or default icon path.
 */
function getRarityIcon(rarity) {
  const key = `icon${rarity.charAt(0).toUpperCase()}${rarity.slice(1)}`;
  return game.settings.get(MODULE_ID, key) || DEFAULT_RARITY_ICONS[rarity];
}

/**
 * GM-only manager for listing, creating, editing, and deleting Mystery Boxes.
 * Opened via `MysteryBox.Manager()` or the Daggerheart Menu button.
 */
export class MysteryBoxManager extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.api.ApplicationV2
) {
  static BASE_APPLICATION = MysteryBoxManager;

  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    id: "dh-mb-manager",
    // Core adds theme classes only to document sheets. These windows hard-code a dark palette,
    // so they pin the dark theme themselves, as core's own Main Menu does. A light variant would
    // double every colour rule.
    classes: ["dh-mystery-box-app", "dh-mystery-box-manager", "themed", "theme-dark"],
    window: {
      title: "Mystery Box Manager",
      icon: "fas fa-box-open",
      resizable: false
    },
    position: {
      width: 900,
      height: "auto"
    },
    actions: {
      createBox: MysteryBoxManager.#onCreateBox,
      editBox: MysteryBoxManager.#onEditBox,
      deleteBox: MysteryBoxManager.#onDeleteBox,
      regenerateItem: MysteryBoxManager.#onRegenerateItem
    }
  }, { inplace: false });

  static PARTS = {
    list: {
      template: `modules/${MODULE_ID}/templates/mb-manager.hbs`
    }
  };

  /**
   * Build context data for the manager template.
   * Groups boxes by rarity tier in canonical order for sectioned display.
   * @param {object} options - Render options from the AppV2 lifecycle.
   * @returns {Promise<object>} Template context with rarityGroups array.
   */
  async _prepareContext(options) {
    const RARITY_ORDER = ["common", "uncommon", "rare", "legendary"];
    const boxes = game.settings.get(MODULE_ID, "boxes");

    // Build a map: rarity → array of box display objects
    const grouped = {};
    for (const [id, box] of Object.entries(boxes)) {
      const rarity = box.rarity || "common";
      if (!grouped[rarity]) grouped[rarity] = [];
      grouped[rarity].push({
        id,
        name: box.name,
        itemCount: box.items.length,
        icon: getRarityIcon(rarity)
      });
    }

    // Build ordered array, skipping empty groups
    const rarityGroups = RARITY_ORDER
      .filter(r => grouped[r]?.length)
      .map(r => ({
        rarity: r,
        label: r.charAt(0).toUpperCase() + r.slice(1),
        boxes: grouped[r]
      }));

    return { rarityGroups };
  }

  /**
   * Opens the editor in create mode.
   * @param {PointerEvent} event - The triggering click event.
   * @param {HTMLElement} target - The action button element.
   */
  static #onCreateBox(event, target) {
    new MysteryBoxEditor({ managerApp: this }).render({ force: true });
  }

  /**
   * Opens the editor in edit mode for the selected box.
   * @param {PointerEvent} event - The triggering click event.
   * @param {HTMLElement} target - The action button element with data-id.
   */
  static #onEditBox(event, target) {
    const boxId = target.dataset.id;
    new MysteryBoxEditor({ boxId, managerApp: this }).render({ force: true });
  }

  /**
   * Regenerates the world item for a box if it is missing.
   * @param {PointerEvent} event - The triggering click event.
   * @param {HTMLElement} target - The action button element with data-id.
   */
  static async #onRegenerateItem(event, target) {
    const boxId = target.dataset.id;
    const boxes = game.settings.get(MODULE_ID, "boxes");
    const box = boxes[boxId];
    if (!box) return;

    const existingItem = game.items.find(
      (i) => i.type === "loot" && i.getFlag(MODULE_ID, "boxId") === boxId
    );
    if (existingItem) {
      ui.notifications.warn(`Item for "${box.name}" already exists.`);
      return;
    }

    const boxConfig = {
      mode: "percentage",
      raffleCount: 1,
      raffleMaximum: 1,
      ...box
    };
    await MysteryBoxEditor.createWorldItem(boxId, boxConfig);
  }

  /**
   * Deletes a Mystery Box config from settings and removes its world item.
   * @param {PointerEvent} event - The triggering click event.
   * @param {HTMLElement} target - The action button element with data-id.
   */
  static async #onDeleteBox(event, target) {
    const boxId = target.dataset.id;
    const boxes = foundry.utils.deepClone(game.settings.get(MODULE_ID, "boxes"));
    const boxName = boxes[boxId]?.name;
    if (!boxName) return;

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Delete Mystery Box" },
      content: `<p>Delete <strong>${foundry.utils.escapeHTML(boxName)}</strong>? This cannot be undone.</p>`,
      yes: { default: true }
    });
    if (!confirmed) return;

    try {
      delete boxes[boxId];
      await game.settings.set(MODULE_ID, "boxes", boxes);

      // Also remove matching world item by flag ID
      const worldItem = game.items.find(
        (i) => i.type === "loot" && i.getFlag(MODULE_ID, "boxId") === boxId
      );
      if (worldItem) await worldItem.delete();
    } catch (err) {
      ui.notifications.error("Failed to delete Mystery Box.");
      console.error(err);
    }

    this.render({ parts: ["list"] });
  }
}
