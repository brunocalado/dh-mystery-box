/*!
 * Daggerheart: 🎁 Mystery Box
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MysteryBoxManager } from "./mb-manager.js";
import { MysteryBoxOpener } from "./mb-opener.js";
import { MysteryBoxEditor } from "./mb-editor.js";
import { MysteryBoxSettingsApp } from "./mb-settings.js";
import { MysteryBoxPartyActorMenu } from "./mb-party-actor-menu.js";
import { DEFAULT_RARITY_ICONS, MODULE_ID, RARITIES, SOCKET_EVENT } from "./constants.js";
import { isMaskedForUser } from "./mb-helpers.js";

/**
 * Register module settings and preload Handlebars templates.
 * Triggered by the Foundry `init` hook.
 */
Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "boxes", {
    scope: "world",
    config: false,
    type: Object,
    default: {}
  });

  game.settings.register(MODULE_ID, "soundCommon", {
    scope: "world",
    config: false,
    type: String,
    default: `modules/${MODULE_ID}/assets/audio/box-common.mp3`
  });

  game.settings.register(MODULE_ID, "soundUncommon", {
    scope: "world",
    config: false,
    type: String,
    default: `modules/${MODULE_ID}/assets/audio/box-uncommon.mp3`
  });

  game.settings.register(MODULE_ID, "soundRare", {
    scope: "world",
    config: false,
    type: String,
    default: `modules/${MODULE_ID}/assets/audio/box-rare.mp3`
  });

  game.settings.register(MODULE_ID, "soundLegendary", {
    scope: "world",
    config: false,
    type: String,
    default: `modules/${MODULE_ID}/assets/audio/box-legendary.mp3`
  });

  game.settings.register(MODULE_ID, "emptySound", {
    scope: "world",
    config: false,
    type: String,
    default: `modules/${MODULE_ID}/assets/audio/empty.mp3`
  });

  game.settings.register(MODULE_ID, "chatMessageMode", {
    name: "Chat Message Visibility",
    hint: "Determines who sees the chat message when a Mystery Box is opened.",
    scope: "world",
    config: true,
    type: String,
    choices: {
      "public": "Public (Visible to Everyone)",
      "gm": "GM Only (Whisper)"
    },
    default: "gm"
  });

  game.settings.register(MODULE_ID, "debugLogs", {
    name: "Debug Logs",
    hint: "If enabled, detailed logs about item rolls (Name, Chance, Roll Result) will be printed to the console.",
    scope: "world",
    config: true,
    type: Boolean,
    default: false
  });

  game.settings.register(MODULE_ID, "defaultOpeningStyle", {
    scope: "world",
    config: false,
    type: String,
    default: "sound"
  });

  game.settings.register(MODULE_ID, "defaultMode", {
    scope: "world",
    config: false,
    type: String,
    default: "percentage"
  });

  game.settings.register(MODULE_ID, "boxesCategorized", {
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });

  // The key is stored on items, so it is the module id and never changes.
  CONFIG.DH.ITEM.itemCategories[MODULE_ID] = { label: "Mystery Box", sheetGroup: "Mystery Boxes" };

  // --- Default Asset Paths (managed via settings menu) ---
  game.settings.register(MODULE_ID, "iconCommon", {
    scope: "world",
    config: false,
    type: String,
    default: DEFAULT_RARITY_ICONS.common
  });

  game.settings.register(MODULE_ID, "iconUncommon", {
    scope: "world",
    config: false,
    type: String,
    default: DEFAULT_RARITY_ICONS.uncommon
  });

  game.settings.register(MODULE_ID, "iconRare", {
    scope: "world",
    config: false,
    type: String,
    default: DEFAULT_RARITY_ICONS.rare
  });

  game.settings.register(MODULE_ID, "iconLegendary", {
    scope: "world",
    config: false,
    type: String,
    default: DEFAULT_RARITY_ICONS.legendary
  });

  // No bundled opening videos ship with the module; GMs can set their own via the settings menu.
  game.settings.register(MODULE_ID, "videoCommon", {
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register(MODULE_ID, "videoUncommon", {
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register(MODULE_ID, "videoRare", {
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register(MODULE_ID, "videoLegendary", {
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register(MODULE_ID, "partyActorId", {
    name: "Party Actor",
    hint: "Select the shared party actor that receives loot when the party toggle is active in the opener. " +
          "IMPORTANT: The chosen actor must have 'Owner' permission set for all non-GM players (Configure \u2192 " +
          "Permissions \u2192 set every player to 'Owner'). Without this, players cannot receive items on it. " +
          "The party toggle in the opener will only appear when this setting has a valid actor ID.",
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  game.settings.registerMenu(MODULE_ID, "partyActorMenu", {
    name: "Party Actor",
    label: "Select Party Actor",
    hint: "Choose the actor that will receive items when the party loot toggle is active.",
    icon: "fas fa-users",
    type: MysteryBoxPartyActorMenu,
    restricted: true
  });

  game.settings.registerMenu(MODULE_ID, "defaultAssetsMenu", {
    name: "Default Assets",
    label: "Configure Default Assets",
    hint: "Configure default icons and opening videos used for each rarity tier.",
    icon: "fas fa-images",
    type: MysteryBoxSettingsApp,
    restricted: true
  });

  foundry.applications.handlebars.loadTemplates([
    `modules/${MODULE_ID}/templates/mb-manager.hbs`,
    `modules/${MODULE_ID}/templates/mb-editor.hbs`,
    `modules/${MODULE_ID}/templates/mb-opener.hbs`,
    `modules/${MODULE_ID}/templates/mb-reveal.hbs`,
    `modules/${MODULE_ID}/templates/mb-chat-card.hbs`,
    `modules/${MODULE_ID}/templates/mb-settings-menu.hbs`,
    `modules/${MODULE_ID}/templates/mb-import-dialog.hbs`,
    `modules/${MODULE_ID}/templates/mb-editor-config.hbs`,
    `modules/${MODULE_ID}/templates/mb-party-actor-menu.hbs`
  ]);
});

/**
 * Serializes async tasks by chaining each onto the last promise.
 * Prevents race conditions when multiple concurrent hooks write to the same resource.
 */
class TaskQueue {
  constructor() {
    this.last = Promise.resolve();
  }

  /**
   * Push a new async task onto the queue.
   * The task runs only after all previously queued tasks have resolved.
   * @param {Function} fn - Async function to execute.
   * @returns {Promise<void>}
   */
  push(fn) {
    this.last = this.last.then(async () => {
      try {
        await fn();
      } catch (err) {
        console.error(`[${MODULE_ID}] TaskQueue error:`, err);
      }
    });
    return this.last;
  }
}

// Module-level queue — serializes all createItem settings writes
const _boxInstallQueue = new TaskQueue();

/**
 * Put every new box in its category, wherever it comes from: the editor, a compendium, an export or another actor.
 * Triggered by the Foundry `preCreateItem` hook.
 * @param {Item} item - The item about to be created.
 */
Hooks.on("preCreateItem", item => {
  if (item.type !== "loot" || !item.getFlag(MODULE_ID, "boxId") || item.system.category) return;
  item.updateSource({ "system.category": MODULE_ID });
});

/**
 * Auto-install the config of a box that arrives with its item, in the world or on an actor:
 * from a compendium, an export or another world.
 * Synchronous hook callback; the async write is serialized via TaskQueue to prevent
 * race conditions during batch imports.
 * Triggered by the Foundry `createItem` hook.
 * @param {Item} item - The newly created item.
 */
Hooks.on("createItem", item => {
  // The setting is rewritten whole, so only one GM may do it.
  if (!game.user.isActiveGM) return;
  const boxId = item.getFlag(MODULE_ID, "boxId");
  if (!boxId) return;
  const embeddedConfig = item.getFlag(MODULE_ID, "config");
  if (!embeddedConfig) return;

  _boxInstallQueue.push(async () => {
    const boxes = foundry.utils.deepClone(game.settings.get(MODULE_ID, "boxes"));
    if (boxes[boxId]) return;

    boxes[boxId] = embeddedConfig;
    await game.settings.set(MODULE_ID, "boxes", boxes);
    ui.notifications.info(`Mystery Box "${embeddedConfig.name}" auto-installed from imported item.`);
  });
});

/**
 * Put the boxes made before the category existed in it: the world's items and every actor's.
 * Runs once per world, on one GM client. A GM who clears a box's category afterwards keeps it cleared.
 */
async function categorizeExistingBoxes() {
  if (!game.user.isActiveGM || game.settings.get(MODULE_ID, "boxesCategorized")) return;

  const operations = [];
  for (const [parent, items] of [[null, game.items], ...game.actors.map(actor => [actor, actor.items])]) {
    const updates = items
      .filter(i => i.type === "loot" && i.getFlag(MODULE_ID, "boxId") && !i.system.category)
      .map(i => ({ _id: i.id, "system.category": MODULE_ID }));
    if (updates.length) operations.push({ action: "update", documentName: "Item", parent, updates });
  }

  if (operations.length) await foundry.documents.modifyBatch(operations);
  // Last, so a client that closes half way finishes on the next load.
  await game.settings.set(MODULE_ID, "boxesCategorized", true);
}

/**
 * Expose the global MysteryBox API once the game is ready.
 * Triggered by the Foundry `ready` hook.
 */
Hooks.once("ready", () => {
  categorizeExistingBoxes();

  // Party-mode effects from another client; a message never comes back to the client that sent it.
  game.socket.on(SOCKET_EVENT, payload => {
    // The rarity becomes part of a setting key, and reading an unknown setting throws.
    if (payload?.type !== "playEffect" || !RARITIES.includes(payload.rarity)) return;
    MysteryBoxOpener.playEffect(payload);
  });

  globalThis.MysteryBox = {
    /**
     * Opens the Mystery Box Manager window. GM only.
     */
    Manager() {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can manage Mystery Boxes.");
        return;
      }
      new MysteryBoxManager().render(true);
    },

    /**
     * Opens the Mystery Box Opener for the current player.
     */
    Open() {
      new MysteryBoxOpener().render(true);
    },

    /**
     * Programmatically create a Mystery Box and its world item without opening any UI.
     * GM only. Intended for macro usage.
     * Triggered by user macro execution via the global MysteryBox API.
     * @param {object} options - The creation options.
     * @param {object} options.config - Box configuration.
     * @param {string} options.config.name - Display name for the box (required).
     * @param {"common"|"uncommon"|"rare"|"legendary"} [options.config.rarity="common"] - Rarity tier.
     * @param {"video"|"confetti"|"sound"|"none"} [options.config.openingStyle="video"] - Opening animation style.
     * @param {"percentage"|"raffle"} [options.config.mode="percentage"] - Item resolution mode.
     * @param {number} [options.config.raffleCount=1] - Number of raffle draws.
     * @param {number} [options.config.raffleMaximum=1] - Maximum raffle winners.
     * @param {string} [options.config.description=""] - HTML description for the created world item.
     * @param {Array<{uuid: string, chance: number}>} options.items - Items to include in the box.
     * @returns {Promise<void>}
     */
    async CreateBox({ config = {}, items = [] } = {}) {
      if (!game.user.isGM) {
        ui.notifications.warn("Only the GM can create Mystery Boxes.");
        return;
      }

      const {
        name,
        rarity = "common",
        openingStyle = "video",
        mode = "percentage",
        raffleCount = 1,
        raffleMaximum = 1,
        description = ""
      } = config;

      if (!name?.trim()) {
        ui.notifications.error("MysteryBox.CreateBox: 'config.name' is required.");
        return;
      }

      if (!Array.isArray(items) || items.length === 0) {
        ui.notifications.error("MysteryBox.CreateBox: 'items' must be a non-empty array.");
        return;
      }

      const resolvedItems = [];
      for (const entry of items) {
        const doc = await fromUuid(entry.uuid);
        if (!doc) {
          ui.notifications.warn(`MysteryBox.CreateBox: Item with UUID "${entry.uuid}" not found — skipping.`);
          continue;
        }
        resolvedItems.push({ uuid: entry.uuid, chance: entry.chance ?? 100 });
      }

      if (resolvedItems.length === 0) {
        ui.notifications.error("MysteryBox.CreateBox: No valid items after UUID resolution.");
        return;
      }

      const boxId = foundry.utils.randomID();
      const boxConfig = { name, rarity, openingStyle, mode, raffleCount, raffleMaximum, description, items: resolvedItems };
      const boxes = foundry.utils.deepClone(game.settings.get(MODULE_ID, "boxes"));
      boxes[boxId] = boxConfig;
      await game.settings.set(MODULE_ID, "boxes", boxes);

      await MysteryBoxEditor.createWorldItem(boxId, boxConfig);
    }
  };
});

/**
 * Inject a "Mystery Box" button into the Daggerheart Menu.
 * Triggered by the Foundry `renderDaggerheartMenu` hook.
 * @param {ApplicationV2} app - The DaggerheartMenu application instance.
 * @param {HTMLElement} html - The rendered HTML element.
 */
Hooks.on("renderDaggerheartMenu", (app, html) => {
  const myButton = document.createElement("button");
  myButton.type = "button";
  myButton.innerHTML = `<i class="fas fa-box-open"></i> Manage Mystery Boxes`;
  myButton.classList.add("dh-custom-btn");
  myButton.style.marginTop = "0px";
  myButton.style.width = "100%";

  myButton.addEventListener("click", (event) => {
    event.preventDefault();
    if (globalThis.MysteryBox) globalThis.MysteryBox.Manager();
    else ui.notifications.warn("Mystery Box module is not ready yet.");
  });

  const fieldset = html.querySelector("fieldset");
  if (fieldset) {
    const newFieldset = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = "Mystery Box";
    newFieldset.appendChild(legend);
    newFieldset.appendChild(myButton);
    fieldset.after(newFieldset);
  } else {
    html.appendChild(myButton);
  }
});

/**
 * Keep a box that Unidentified hides from this user in the plain loot section: the "Mystery Boxes"
 * section would tell what it is. Only the sheet's render context changes, never the item.
 * Nice Sheets builds its own sections (`context.nice.inventory`) from the system's before this hook.
 * Triggered by the Foundry `preRenderActorSheetV2` hook.
 * @param {ApplicationV2} app     - The actor sheet about to render.
 * @param {object}        context - Its render context.
 */
Hooks.on("preRenderActorSheetV2", (app, context) => {
  const boxes = app.document.items.filter(item => item.system.category === MODULE_ID);
  const masked = new Set(boxes.filter(isMaskedForUser));
  if (!masked.size) return;

  const { sheetGroup } = CONFIG.DH.ITEM.itemCategories[MODULE_ID];
  for (const inventory of [context.inventory, context.nice?.inventory]) {
    const section = inventory?.sections?.find(({ title }) => title === sheetGroup);
    if (!section) continue;

    // The plain section comes first; the category sections after it are loot too.
    const loot = inventory.sections.find(({ type }) => type === "loot");
    loot.collection = [...loot.collection, ...section.collection.filter(item => masked.has(item))]
      .sort((a, b) => a.sort - b.sort);
    section.collection = section.collection.filter(item => !masked.has(item));
    // Asked of the actor, not of the section: Nice Sheets keeps an empty one while its boxes are in containers.
    if (masked.size === boxes.length) inventory.sections = inventory.sections.filter(other => other !== section);
  }
});

/**
 * Apply shimmer + shake visual effect to Mystery Box item icons on the character sheet.
 * Triggered by the Foundry `renderCharacterSheet` hook.
 * @param {ApplicationV2} app  - The CharacterSheet application instance.
 * @param {HTMLElement}   html - The rendered root HTML element.
 */
Hooks.on("renderCharacterSheet", (app, html) => {
    const actor = app.document;
    if (!actor || actor.type !== "character") return;

    // Defer until the browser has painted the frame to ensure the DOM is fully settled
    requestAnimationFrame(() => _applyMysteryBoxIconEffects(html, actor));
});

/**
 * Locate every item row whose item carries the dh-mystery-box `boxId` flag,
 * then wrap its icon element with the shimmer/shake container class.
 * Triggered indirectly by the `renderCharacterSheet` hook via requestAnimationFrame.
 * @param {HTMLElement} form  - The root DOM element of the rendered sheet.
 * @param {Actor}       actor - The actor document.
 */
function _applyMysteryBoxIconEffects(form, actor) {
    const itemRows = form.querySelectorAll("[data-item-id]");

    for (const row of itemRows) {
        const itemId = row.dataset.itemId;
        const item = actor.items.get(itemId);
        if (!item) continue;

        const boxId = item.getFlag(MODULE_ID, "boxId");
        if (!boxId || isMaskedForUser(item)) continue;

        const iconImg = row.querySelector(".item-img");
        if (!iconImg) continue;

        const iconContainer = iconImg.parentElement;
        if (!iconContainer) continue;

        // Skip if already applied to avoid animation restart on re-renders
        if (iconContainer.classList.contains("dh-mb-icon-container")) continue;

        const rarity = item.getFlag(MODULE_ID, "config")?.rarity ?? "common";
        iconContainer.classList.add("dh-mb-icon-container");
        iconContainer.dataset.mbRarity = rarity;
        // A real element, not ::after: sheets draw their own layers on the portrait's pseudo-elements
        // (Nice Sheets puts its Hope/Fear dice there), and two rules on one pseudo-element merge.
        const shimmer = document.createElement("span");
        shimmer.className = "dh-mb-shimmer";
        shimmer.inert = true;
        iconContainer.append(shimmer);

        // Full inventory rows only — compact sidebar rows have no `.item-label`. The tag is added
        // on every sheet and only sheets that style it show it (CSS hides it elsewhere).
        const itemName = row.querySelector(".item-label .item-name");
        if (itemName) {
            const tag = document.createElement("span");
            tag.className = "dh-mb-rarity-tag";
            tag.dataset.mbRarity = rarity;
            tag.textContent = rarity.charAt(0).toUpperCase() + rarity.slice(1);
            // Before the system's hover chevron, which closes the name.
            itemName.insertBefore(tag, itemName.querySelector(":scope > .expanded-icon"));
        }

        // A re-render replaces the row, and new elements start their loops from zero. Pinning them
        // to the document timeline keeps the sweep and the shake in phase across renders.
        for (const animation of iconContainer.getAnimations({ subtree: true })) {
            if (animation instanceof CSSAnimation) animation.startTime = 0;
        }
    }
}
