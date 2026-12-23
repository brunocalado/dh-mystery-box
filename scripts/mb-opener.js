/*!
 * Daggerheart: 🎁 Mystery Box
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MysteryBoxReveal } from "./mb-reveal.js";
import { MysteryBoxConfetti } from "./mb-confetti.js";
import { loadPool, rollRewards, deliver } from "./mb-opening.js";
import { getDisplayIdentity, isMasked, usesNiceSheets } from "./mb-helpers.js";
import { MODULE_ID } from "./constants.js";

/**
 * Player-facing UI for selecting and opening Mystery Boxes.
 * Finds consumable items on the linked actor whose names match registered boxes.
 * Opened via `MysteryBox.Open()` or the compendium macro.
 */
export class MysteryBoxOpener extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.api.ApplicationV2
) {
  static BASE_APPLICATION = MysteryBoxOpener;

  /** Rolling is async: without this, a second click would roll the same box again. */
  #opening = false;

  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    id: "dh-mb-opener",
    classes: ["dh-mystery-box-app", "dh-mystery-box-opener", "themed", "theme-dark"],
    window: {
      title: "Open Mystery Box",
      icon: "fas fa-box-open",
      resizable: true
    },
    position: {
      width: 700,
      height: "auto"
    },
    actions: {
      openBox: MysteryBoxOpener.#onOpenBox
    }
  }, { inplace: false });

  static PARTS = {
    list: {
      template: `modules/${MODULE_ID}/templates/mb-opener.hbs`
    }
  };

  /**
   * Build context data for the opener template.
   * Matches actor loot items against registered Mystery Boxes via module flag ID.
   * @param {object} options - Render options from AppV2 lifecycle.
   * @returns {Promise<object>} Template context with available boxes array.
   */
  async _prepareContext(options) {
    const actor = game.user.character;
    if (!actor) {
      return { boxes: [], noActor: true };
    }

    const boxes = game.settings.get(MODULE_ID, "boxes");

    const available = [];
    for (const item of actor.items) {
      if (item.type !== "loot") continue;
      const flagBoxId = item.getFlag(MODULE_ID, "boxId");
      if (!flagBoxId || !boxes[flagBoxId]) continue;
      // Skip items with no remaining quantity — they should have been deleted on last use.
      if ((item.system.quantity ?? 1) <= 0) continue;
      // Unidentified lets no player use an item it hides, and listing the box would name it.
      if (!game.user.isGM && isMasked(item)) continue;
      const boxConfig = boxes[flagBoxId];
      available.push({
        actorItemId: item.id,
        boxId: flagBoxId,
        boxName: item.name,
        img: item.img,
        rarity: boxConfig.rarity ?? "common",
        itemCount: boxConfig.items.length,
        quantity: item.system.quantity ?? 1
      });
    }

    const partyActorId = game.settings.get(MODULE_ID, "partyActorId");
    const partyActor = partyActorId ? game.actors.get(partyActorId) : null;
    const partyActorEnabled = !!partyActor;

    return {
      boxes: available,
      noActor: false,
      partyActorEnabled,
      partyActorName: partyActor?.name ?? ""
    };
  }

  /**
   * Match the opening user's character sheet, then wire the party toggle button click handler.
   * Triggered by the AppV2 _onRender lifecycle stage.
   * @param {object} context - Prepared template context.
   * @param {object} options - Render options.
   */
  _onRender(context, options) {
    // Re-checked on every render, so a sheet switch shows on the next open.
    this.element.classList.toggle("dh-mb-nice", usesNiceSheets());

    const toggleBtn = this.element.querySelector("#mb-party-toggle");
    if (!toggleBtn) return;

    toggleBtn.addEventListener("click", () => {
      const isActive = toggleBtn.dataset.active === "true";
      const next = !isActive;
      toggleBtn.dataset.active = String(next);
      toggleBtn.setAttribute("aria-pressed", String(next));
    });
  }

  /**
   * Handle the "Open" action: find the box, its configuration and who receives the items.
   * @param {PointerEvent} event - The triggering click event.
   * @param {HTMLElement} target - The action button with data-box-id and data-actor-item-id.
   */
  static async #onOpenBox(event, target) {
    const actorItemId = target.dataset.actorItemId;
    const actor = game.user.character;

    if (!actor) {
      ui.notifications.warn("No linked actor found.");
      return;
    }

    const actorItem = actor.items.get(actorItemId);
    if (!actorItem) {
      ui.notifications.warn("Mystery Box item not found on your character.");
      return;
    }

    const boxId = target.dataset.boxId;
    const boxes = game.settings.get(MODULE_ID, "boxes");
    const boxConfig = boxes[boxId];

    if (!boxConfig) {
      ui.notifications.warn(
        "This Mystery Box is not configured in this world. Ask your GM to import the item into the world first."
      );
      return;
    }

    // Read party toggle state from the opener's own DOM
    const toggleBtn = this.element?.querySelector("#mb-party-toggle");
    const sendToParty = toggleBtn?.dataset.active === "true";
    const partyActorId = sendToParty ? game.settings.get(MODULE_ID, "partyActorId") : null;
    const partyActor = partyActorId ? game.actors.get(partyActorId) : null;

    if (sendToParty && !partyActor) {
      ui.notifications.warn("Party actor not found. Opening normally.");
    }

    if (this.#opening) return;
    this.#opening = true;
    try {
      await this.#openBox(actorItem, boxConfig, partyActor);
    } finally {
      this.#opening = false;
    }
  }

  /**
   * Check, roll, then consume the box and grant its items. Nothing is written until everything that
   * can refuse the rewards has been asked, so a box is never spent without giving them. The dice come
   * first, or the items would show on an open sheet before they land. The effect comes last: a page
   * reload during its video would otherwise lose the rewards or roll them again.
   * @param {Item} box - The box item on the opener's actor.
   * @param {object} boxConfig - The box's configuration.
   * @param {Actor|null} partyActor - The party actor in party mode, else null.
   */
  async #openBox(box, boxConfig, partyActor) {
    const { actor } = box;
    const targetActor = partyActor ?? actor;

    if (!targetActor.isOwner) {
      ui.notifications.warn(`You need to own ${targetActor.name} to send loot to it.`);
      return;
    }

    const pool = await loadPool(boxConfig);
    if (boxConfig.items.length && !pool.length) {
      ui.notifications.warn(`None of the items in "${boxConfig.name}" exist any more. Ask your GM to fix the box.`);
      return;
    }

    const refused = pool.find(({ item }) => !targetActor.system.isItemValid(item));
    if (refused) {
      const type = game.i18n.localize(`TYPES.Item.${refused.item.type}`);
      ui.notifications.warn(`This box can give a ${type}, which ${targetActor.name} can't hold. It was not opened.`);
      return;
    }

    const rewards = await rollRewards(boxConfig, pool);
    const received = await deliver(box, targetActor, rewards);
    if (!received) return;

    if (received.length === 0) {
      const emptySoundPath = game.settings.get(MODULE_ID, "emptySound");
      if (emptySoundPath) {
        foundry.audio.AudioHelper.play({ src: emptySoundPath, volume: 0.8, loop: false }, false);
      }

      const titleColor = "#C9A060";

      const content = `
      <div class="chat-card" style="border: 2px solid ${titleColor}; border-radius: 8px; overflow: hidden;">
          <header class="card-header flexrow" style="background: #191919 !important; padding: 8px; border-bottom: 2px solid ${titleColor};">
              <h3 class="noborder" style="margin: 0; font-weight: bold; color: ${titleColor} !important; font-family: 'Cinzel', serif; text-align: center; text-transform: uppercase; letter-spacing: 1px; width: 100%;">
                  ${boxConfig.name} Opened!
              </h3>
          </header>
          <div class="card-content" style="background: #222; padding: 20px; min-height: 80px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;">
              <div style="color: #b0b0b0; font-style: italic; font-size: 1.1em;">The box was empty...</div>
          </div>
      </div>`;

      const chatData = {
        speaker: ChatMessage.getSpeaker({ actor }),
        content: content,
        style: CONST.CHAT_MESSAGE_STYLES.OTHER
      };

      // Party mode is always public regardless of the chatMessageMode setting.
      if (!partyActor && game.settings.get(MODULE_ID, "chatMessageMode") === "gm") {
        chatData.whisper = ChatMessage.getWhisperRecipients("GM");
      }
      await ChatMessage.create(chatData);

      this.close();
      return;
    }

    const openingStyle = boxConfig.openingStyle ?? "video";
    if (openingStyle === "video") {
      await MysteryBoxOpener._playOpeningVideo(boxConfig.rarity);
    } else if (openingStyle === "confetti") {
      MysteryBoxOpener._playOpeningSound(boxConfig.rarity);
      new MysteryBoxConfetti().play({ intensity: 4, duration: 5000 });
    } else if (openingStyle === "sound") {
      MysteryBoxOpener._playOpeningSound(boxConfig.rarity);
    }

    if (partyActor) {
      game.socket.emit("module.dh-mystery-box", {
        type: "playEffect",
        openingStyle,
        rarity: boxConfig.rarity ?? "common",
        senderId: game.user.id
      });
    }

    // Never leak the real name or icon of an item Unidentified hides, in the chat card or in the
    // reveal window. Both follow the opener's own role. The whisper target does not matter: even a
    // GM-only whisper stays masked when a player opened the box, so the item is a surprise for the
    // GM's log too, consistent with what the opener sees.
    const rows = received.map(item => ({ item, ...getDisplayIdentity(item, { revealReal: game.user.isGM }) }));

    const titleColor = "#C9A060";
    const partyFooter = partyActor
      ? `<div style="margin-top: 8px; padding: 4px 8px; background: rgba(42, 106, 58, 0.3); border-radius: 4px; border-left: 3px solid #4caf50; color: #88cc88; font-size: 0.85em;">
           <i class="fas fa-users"></i> Items sent to <strong>${partyActor.name}</strong>
         </div>`
      : "";

    const content = `
    <div class="chat-card" style="border: 2px solid ${titleColor}; border-radius: 8px; overflow: hidden;">
        <header class="card-header flexrow" style="background: #191919 !important; padding: 8px; border-bottom: 2px solid ${titleColor};">
            <h3 class="noborder" style="margin: 0; font-weight: bold; color: ${titleColor} !important; font-family: 'Cinzel', serif; text-align: center; text-transform: uppercase; letter-spacing: 1px; width: 100%;">
                ${boxConfig.name} Opened!
            </h3>
        </header>
        <div class="card-content" style="background: #222; padding: 20px; min-height: 80px; display: flex; flex-direction: column; align-items: stretch; justify-content: center; gap: 10px;">
            ${rows.map(row => `
            <div style="display: flex; align-items: center; gap: 10px; background: rgba(0, 0, 0, 0.3); padding: 6px; border-radius: 4px;">
                <img src="${row.img}" style="width: 32px; height: 32px; border: 1px solid #555; border-radius: 4px; object-fit: cover; flex-shrink: 0;">
                <div style="color: #ffffff; font-size: 1.1em; text-shadow: 1px 1px 2px #000;">${row.name}</div>
            </div>`).join("")}
            ${partyFooter}
        </div>
    </div>`;

    const chatData = {
      speaker: ChatMessage.getSpeaker({ actor }),
      content: content,
      style: CONST.CHAT_MESSAGE_STYLES.OTHER
    };

    if (!partyActor && game.settings.get(MODULE_ID, "chatMessageMode") === "gm") {
      chatData.whisper = ChatMessage.getWhisperRecipients("GM");
    }

    await ChatMessage.create(chatData);

    this.close();
    new MysteryBoxReveal(rows, {
      boxName: boxConfig.name,
      rarity: boxConfig.rarity ?? "common",
      sentTo: partyActor?.name ?? null
    }).render(true);
  }

  /**
   * Plays the rarity-specific opening sound effect.
   * Reads the configured path from settings so GMs can override without touching module code.
   * @param {string} [rarity="common"] - The rarity of the box being opened.
   */
  static _playOpeningSound(rarity = "common") {
    const key = `sound${rarity.charAt(0).toUpperCase()}${rarity.slice(1)}`;
    const src = game.settings.get(MODULE_ID, key);
    if (src) {
      foundry.audio.AudioHelper.play({ src, volume: 0.8, loop: false }, false);
    }
  }

  /**
   * Plays the box opening video overlay.
   * No-ops if the GM hasn't configured a video for this rarity — the module ships no bundled videos.
   * @param {string} [rarity="common"] - The rarity of the box to determine which video to play.
   * @returns {Promise<void>} Resolves when the video ends (or immediately if none is configured).
   */
  static async _playOpeningVideo(rarity = "common") {
    // Resolve the video path from settings so GMs can override without touching module code.
    const key = `video${rarity.charAt(0).toUpperCase()}${rarity.slice(1)}`;
    const src = game.settings.get(MODULE_ID, key);
    if (!src) return;

    return new Promise((resolve) => {
      const video = document.createElement("video");
      video.src = src;
      video.style.position = "fixed";
      video.style.top = "0";
      video.style.left = "0";
      video.style.width = "100vw";
      video.style.height = "100vh";
      video.style.zIndex = "100000";
      video.style.objectFit = "cover";
      video.style.pointerEvents = "none";
      video.autoplay = true;

      const cleanup = () => {
        video.remove();
        resolve();
      };

      video.onended = cleanup;
      video.onerror = cleanup;

      document.body.appendChild(video);
    });
  }
}
