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

/** Id of Daggerheart: Nice Sheets, whose sheet our windows match when a player uses it. */
export const NICE_SHEETS_ID = "dh-nice-sheets";

/** Id of Unidentified, whose masks our windows and chat message respect. */
export const UNIDENTIFIED_ID = "dh-unidentified";
