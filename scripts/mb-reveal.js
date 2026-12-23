/*!
 * Daggerheart: 🎁 Mystery Box
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID } from "./constants.js";
import { usesNiceSheets } from "./mb-helpers.js";

/**
 * Display-only UI that shows the player which items they received from a Mystery Box.
 * Rendered after a successful box opening in MysteryBoxOpener.
 */
export class MysteryBoxReveal extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.api.ApplicationV2
) {
  /**
   * @param {{item: Item, name: string, img: string}[]} rows - The received items as they are on the
   *   actor, each with the name and icon this user may see (Unidentified can hide the real ones).
   * @param {object} [box] - What was opened, for the header.
   * @param {string} [box.boxName] - The box's name.
   * @param {string} [box.rarity] - The box's rarity. It colours the whole window, since
   *   Daggerheart items carry no rarity of their own.
   * @param {string|null} [box.sentTo] - The party actor's name in party mode, else null.
   */
  constructor(rows, { boxName = "", rarity = "common", sentTo = null } = {}) {
    super();
    this._rows = rows;
    this._box = { boxName, rarity, sentTo };
  }

  static BASE_APPLICATION = MysteryBoxReveal;

  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    id: "dh-mb-reveal",
    classes: ["dh-mystery-box-app", "dh-mystery-box-reveal", "themed", "theme-dark"],
    window: {
      title: "You received",
      icon: "fas fa-gift",
      resizable: true
    },
    position: {
      width: 420,
      height: "auto"
    },
    actions: {
      viewItem: MysteryBoxReveal.#onViewItem
    }
  }, { inplace: false });

  static PARTS = {
    list: {
      template: `modules/${MODULE_ID}/templates/mb-reveal.hbs`
    }
  };

  /**
   * Build context for the reveal template.
   * @param {object} options - Render options from AppV2 lifecycle.
   * @returns {Promise<object>} Template context with items array and the box.
   */
  async _prepareContext(options) {
    const items = this._rows.map(({ name, img }, index) => ({ name, img, index }));
    return { items, box: this._box };
  }

  /**
   * Match the opening user's character sheet. Keyed on `game.user.character` even in party mode:
   * the window is shown to the user who opened the box, so it follows that user's sheet.
   * Triggered by the AppV2 _onRender lifecycle stage.
   * @param {object} context - Prepared template context.
   * @param {object} options - Render options.
   */
  _onRender(context, options) {
    this.element.classList.toggle("dh-mb-nice", usesNiceSheets());
  }

  /**
   * Open the received item's sheet when the magnifier button is clicked. An item Unidentified
   * hides stays hidden: that module masks the sheet itself.
   * @param {PointerEvent} event - The triggering click event.
   * @param {HTMLElement} target - The action button with data-index.
   */
  static #onViewItem(event, target) {
    const item = this._rows[Number(target.dataset.index)]?.item;
    if (item?.parent.items.has(item.id)) item.sheet.render({ force: true });
    else ui.notifications.warn("That item is no longer in the inventory.");
  }
}
