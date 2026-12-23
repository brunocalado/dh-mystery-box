# Unreleased

- [Breaking][Changed] Needs the Daggerheart system 2.14.1 or later.
- [Added] Mystery Boxes have their own section on character and party sheets, and their own filter in the Compendium Browser.
- [Changed] Boxes already in a world move to the new section the first time a GM opens it.
- [Changed] The import window lists a compendium's items right away instead of loading every item first.
- [Fixed] A box is no longer lost when the party can't hold one of its items. It stays closed and says why.
- [Fixed] The chat message and "You received" list only what really arrived.
- [Fixed] Items from a box remember the compendium they came from, so the system's Refresh from compendium works on them.
- [Changed] Loot and consumables from a box stack with the same item already in the inventory.
- [Fixed] With Unidentified, a player can no longer open a masked box, which could give its items without being used up.
- [Fixed] With Unidentified, a masked box no longer shows a player its shimmer and rarity, and stays among ordinary items until it is identified.
- [Fixed] Viewing an item in "You received" could add a stray copy to the world.
- [Fixed] Box and item names with HTML characters show as written in the chat message.
- [Fixed] On a party opening, every player sees the video at the same time as the player who opened the box.
- [Fixed] Recreating a box's item from the Manager keeps its description.
- [Fixed] With more than one GM connected, only one of them registers an imported box.

# 0.3.0

- [Fixed] Mystery Box windows no longer show a band of the core theme around their content, and the Default Assets, Box Configuration and Import windows are readable when the interface uses the light theme. The windows are always dark.
- [Changed] Rarity colours are the same in every window: steel, emerald, sapphire and gold, the palette Nice Sheets characters already show.
- [Fixed] Headings and the chat card asked for the Aleo font, which nothing loads, and fell back to the browser's serif. They use Cinzel, which the Daggerheart system provides.
- [Fixed] Open Mystery Box: the Open buttons line up when a box name wraps, long names show in full on hover instead of being cut at 30 characters, and the party label no longer spaces out its parentheses.
- [Fixed] Mystery Box Manager: a long box name no longer widens its column.
- [Changed] Mystery Box Editor: the raffle chance moved below the item name, so names have room, and Save is now the most prominent button. Delete and Remove turn red only on hover.
- [Changed] The Mystery Box Manager, Editor, Box Configuration, Import, Default Assets and Party Actor windows share one dark ink-and-gold look, matching the Daggerheart system's gold, in place of the mix of grey, orange, blue and green.
- [Changed] Open Mystery Box and "You received" share the ink-and-gold look in every sheet, and each box in Open Mystery Box has a ring in its rarity colour. Characters using Nice Sheets keep the richer gold skin.
- [Changed] "You received" now names the box you opened, shows its rarity, rings each item in the rarity colour, brings the items in one after another for every player (not only Nice Sheets characters), and in party mode says which actor received the loot. Reduced-motion settings turn the animation off.

# 0.2.4

[Changed]
- New versions are now released by a GitHub workflow and published on foundryvtt.com. The manifest and download links point to the latest GitHub release (`releases/latest/download/module.json`). Installs that still use the old manifest link keep updating, because that link now serves the new manifest.
- The compendiums are kept in the repository as JSON under `packs/_source/` and compiled into the release zip.

# 0.2.3

[Added]
- Compatibility with **Nice Sheets**. On a character using that sheet, Mystery Box rows get a ring and glow in the box's rarity color, a slower tinted shimmer, a breathing glow on legendary boxes, and a rarity tag after the name in the Inventory tab. When the opening player's character uses Nice Sheets, the Open Mystery Box and "You received" windows switch to the sheet's gold-on-dark style, with rarity-colored cards. Detection follows the character's current sheet, so there is nothing to configure.

[Fixed]
- The box shimmer on the character sheet was drawn on the item portrait's `::after`, which sheets that decorate that pseudo-element overwrote: on Nice Sheets the shimmer never showed and only one of the two hover dice appeared. The shimmer now has its own element, and the shake moves only the item art, so a sheet's hover zoom still applies.

[Changed]
- README rewritten. It now documents party loot and the settings, and says that the Video opening style plays only the videos the GM sets in **Configure Default Assets**.

# 0.2.2

[Removed]
- All AI-generated art. Default rarity icons now use Foundry's own core icon library instead of bundled artwork; `banner.webp` and `thumbnail.webp` are now plain black placeholders; the box-opening video style has no bundled default video (GMs can still supply their own via **Configure Default Assets**).
- The `icons/` (detailed variants and unused `avatar.webp`) and `video/` asset folders, and the unused rarity images under `images/`.

[Changed]
- The Mystery Boxes Demo compendium items now use Foundry core chest icons instead of the removed bundled icons.

See `docs/updating-assets-after-ai-removal.md` for how to refresh icons on world items created before this change — this is a manual, opt-in macro, not an automatic migration.

# 0.2.1

[Added]
- Compatibility with the **Unidentified** module: items it has mystified now stay masked (alias name/icon) when drawn from a Mystery Box, both in the "You received" reveal popup and in the opening chat message. Applies whenever the box-opener is not a GM; GMs continue to see real item identity, matching Unidentified's own behavior.
- Declared **Unidentified** as an optional (`recommends`) relationship in `module.json`, mirroring the existing Dice So Nice! entry. No hard dependency — behavior is unchanged when it isn't installed.

[Fixed]
- The reveal popup's magnifier (view item) button looked up the drawn item on `game.user.character` even when "send to party" routed it to the party actor instead, so it usually fell back to a detached temporary copy rather than the real actor-owned item. It now looks up the item on whichever actor actually received it.


# 0.2.0

- v14 only
[Changed]
- Extracted `MODULE_ID` to `scripts/constants.js` and imported throughout all JS files to prevent silent typos and ensure a single source of truth for module identification.
- Added `static BASE_APPLICATION` property to all 8 ApplicationV2 subclasses to comply with v14 architecture and prevent hook dispatch issues.
- Consolidated CSS variables: moved shared `--mbs-*` (settings/editor theme), font family, and border-hover variables to `.dh-mystery-box-app` scope in `mystery-box.css` to eliminate duplication across `mb-settings.css` and `mb-editor-config.css`.
- Replaced hardcoded colors and font families with CSS variables throughout stylesheets to prevent theme inconsistencies and CSS leaks, and improve maintainability.

# 0.1.6

- Party actor setting and picker menu allowing the GM to designate a shared party actor for loot.
- Party toggle button in the Mystery Box Opener that redirects items to the party actor, forces public chat messages, and broadcasts opening effects (sound, confetti, video) to all connected clients via socket.
