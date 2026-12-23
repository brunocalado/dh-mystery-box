/*!
 * Daggerheart: 🎁 Mystery Box
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { debugLog, isMasked } from "./mb-helpers.js";
import { MODULE_ID } from "./constants.js";

/**
 * Selects N unique entries from a weighted pool using a seeded RNG.
 * Each selected entry is removed from the pool so no duplicates occur within one draw.
 * @param {Array<{item: Item, chance: number}>} entries - Pool of candidates; `chance` is the weight.
 * @param {number} count - How many entries to draw.
 * @param {MersenneTwister} rng - Seeded MersenneTwister instance for deterministic randomness.
 * @returns {Array<{item: Item, chance: number}>} The selected entries.
 */
function weightedRandomSelection(entries, count, rng) {
  const pool = [...entries];
  const selected = [];
  const draws = Math.min(count, pool.length);

  for (let i = 0; i < draws; i++) {
    const totalWeight = pool.reduce((sum, entry) => sum + entry.chance, 0);
    if (totalWeight <= 0) break;

    const randomValue = rng.random() * totalWeight;
    let cumulative = 0;
    let chosenIndex = 0;

    for (let j = 0; j < pool.length; j++) {
      cumulative += pool[j].chance;
      if (randomValue < cumulative) {
        chosenIndex = j;
        break;
      }
    }

    selected.push(pool[chosenIndex]);
    pool.splice(chosenIndex, 1);
  }

  return selected;
}

/**
 * Evaluate a 1d100, showing it with Dice So Nice when that module is active.
 * @returns {Promise<number>} The total.
 */
async function rollD100() {
  const roll = new Roll("1d100");
  await roll.evaluate();
  if (game.modules.get("dice-so-nice")?.active && game.dice3d) {
    await game.dice3d.showForRoll(roll, game.user, true);
  }
  return roll.total;
}

/**
 * Load the items a box can give, leaving out the ones that no longer exist. Writes nothing.
 * @param {object} boxConfig - The box's configuration.
 * @returns {Promise<Array<{item: Item, chance: number}>>}
 */
export async function loadPool(boxConfig) {
  const pool = [];
  for (const { uuid, chance } of boxConfig.items) {
    const item = await fromUuid(uuid);
    if (item) pool.push({ item, chance });
    else console.warn(`[${MODULE_ID}] Item UUID "${uuid}" no longer exists. Skipping.`);
  }
  return pool;
}

/**
 * Roll what a box gives, showing the dice. Writes nothing.
 * @param {object} boxConfig - The box's configuration.
 * @param {Array<{item: Item, chance: number}>} pool - The candidates, from `loadPool`.
 * @returns {Promise<Item[]>} The source items to grant.
 */
export async function rollRewards(boxConfig, pool) {
  return boxConfig.mode === "raffle" ? rollRaffle(boxConfig, pool) : rollPercentages(pool);
}

/** Raffle mode: a visible 1d100 seeds a weighted draw of a random number of items. */
async function rollRaffle(boxConfig, pool) {
  const seed = await rollD100();

  // Seed MersenneTwister with the roll result and current timestamp for maximum entropy
  const now = Date.now();
  const rng = new foundry.dice.MersenneTwister();
  rng.seedArray([
    seed,
    now & 0xFFFFFFFF,
    Math.floor(now / 0x100000000)
  ]);

  const minDraw = boxConfig.raffleCount ?? 1;
  const maxDraw = boxConfig.raffleMaximum ?? minDraw;
  const randomDraw = Math.floor(rng.random() * (maxDraw - minDraw + 1)) + minDraw;
  const drawCount = Math.min(randomDraw, pool.length);

  debugLog("group", `[Mystery Box] 🎲 Raffle Draw: "${boxConfig.name}"`);
  debugLog("log", `Seed (1d100): ${seed}`);
  debugLog("log", `Pool Size: ${pool.length}`);
  debugLog("log", `Draw Target: ${randomDraw} (Min: ${minDraw}, Max: ${maxDraw}) -> Actual: ${drawCount}`);
  debugLog("table", pool.map(({ item, chance }) => ({ Name: item.name, Weight: chance })));
  if (drawCount < randomDraw) {
    debugLog("warn", `Draw count clamped from ${randomDraw} to ${pool.length} (pool size)`);
  }

  const rewards = weightedRandomSelection(pool, drawCount, rng).map(entry => entry.item);

  debugLog("log", `Results (${rewards.length}):`);
  rewards.forEach(item => debugLog("log", `  🎉 ${item.name}`));
  debugLog("groupEnd");
  return rewards;
}

/** Percentage mode: each item rolls independently against its own chance. */
async function rollPercentages(pool) {
  const rewards = [];
  for (const { item, chance } of pool) {
    // Skip the roll entirely for guaranteed items: a 100% chance needs no RNG.
    if (chance >= 100) {
      debugLog("log", `[Mystery Box] MODE: PERCENTAGE | Item: "${item.name}" | Chance: 100% | Result: ADDED (guaranteed)`);
      rewards.push(item);
      continue;
    }

    const total = await rollD100();
    const success = total <= chance;
    debugLog("log", `[Mystery Box] MODE: PERCENTAGE | Item: "${item.name}" | Chance: ${chance}% | Rolled: ${total} | Result: ${success ? "ADDED" : "SKIPPED"}`);
    if (success) rewards.push(item);
  }
  return rewards;
}

/**
 * The system's own stacking rule (`itemIsIdentical` in its helpers/utils.mjs), which it does not expose.
 * The type is compared too: items made by hand have no source and often no description.
 */
function isSameItem(a, b) {
  return a.type === b.type
    && a._stats.compendiumSource === b._stats.compendiumSource
    && a.name === b.name
    && a.system.description === b.system.description;
}

/**
 * Consume one box and grant its rewards in a single batch, so the box is never spent for nothing.
 * Check with `isItemValid` first that the target can hold the rewards: an entry the client drops
 * from a batch (invalid data, a type the actor refuses) does not stop the other operations.
 * @param {Item} box - The box item on the opener's actor.
 * @param {Actor} targetActor - Who receives the rewards. The user must own it.
 * @param {Item[]} rewards - The source items to grant.
 * @returns {Promise<Item[]|null>} The items as they are on the actor, or null if the box was not consumed.
 */
export async function deliver(box, targetActor, rewards) {
  const { actor } = box;
  const remaining = box.system.quantity - 1;
  const { unquantifiable } = targetActor.system.metadata;
  const data = [];
  const quantities = new Map(); // id of an item already on the actor -> its new quantity

  const ids = rewards.map(item => {
    // Unlike toObject(), this keeps the compendium the item came from, which the system's
    // "Refresh from compendium" needs.
    const source = game.items.fromCompendium(item, { clearFolder: true });
    // Features have no quantity, and characters list each weapon and armor on its own row.
    // Unidentified refuses a player's change to a masked item, so a reward stacked on one would be lost.
    const stacks = "quantity" in source.system && !unquantifiable.includes(source.type) && !isMasked(source);
    // The box being opened is about to change or go, so nothing stacks on it.
    const twin = stacks && targetActor.items.find(i => i !== box && !isMasked(i) && isSameItem(i, source));
    if (twin) {
      quantities.set(twin.id, (quantities.get(twin.id) ?? twin.system.quantity) + source.system.quantity);
      return twin.id;
    }
    source._id = foundry.utils.randomID();
    data.push(source);
    return source._id;
  });

  const operations = [remaining > 0
    ? { action: "update", documentName: "Item", parent: actor, updates: [{ _id: box.id, "system.quantity": remaining }] }
    : { action: "delete", documentName: "Item", parent: actor, ids: [box.id] }];
  if (quantities.size) operations.push({
    action: "update", documentName: "Item", parent: targetActor,
    updates: Array.from(quantities, ([_id, quantity]) => ({ _id, "system.quantity": quantity }))
  });
  if (data.length) operations.push({ action: "create", documentName: "Item", parent: targetActor, data, keepId: true });

  try {
    await foundry.documents.modifyBatch(operations);
  } catch (err) {
    ui.notifications.error("The Mystery Box could not be opened.");
    console.error(err);
    return null;
  }
  // A refused operation may only raise a notification, so the box itself says whether the batch happened.
  if ((actor.items.get(box.id)?.system.quantity ?? 0) > remaining) return null;
  return ids.map(id => targetActor.items.get(id)).filter(Boolean);
}
