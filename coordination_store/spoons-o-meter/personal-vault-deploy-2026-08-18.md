# spoons-o-meter/personal-vault-deploy-2026-08-18 — FINAL (overwrites INCOMPLETE entry)

Date: 2026-08-18 · Branch: feat/spoons-o-meter · Commit: 9c1068b
Status: COMPLETE (re-run of failed job; previous agent deployed to wrong vault)

## Vault paths (from ~/.config/obsidian/obsidian.json)
- **Personal (tracker vault — CORRECT target)**: `/home/baphled/vaults/Personal` (contains `Trackers/`, `Class/`, `_config/trackers/`, `widgets/`)
- **baphled (knowledge vault — WRONG target, undone)**: `/home/baphled/vaults/baphled`

## FileClass (Personal vault)
- Path: `/home/baphled/vaults/Personal/Class/🥄 Spoons Check.md`
- Format matches sibling FileClasses (e.g. `Class/📊 State Check.md`): tagNames `[type/spoons-check]`, FileClass v2.9, `limit: 20`, `mapWithTag: false`, fieldsOrder list, `icon: utensils`.
- Fields:
  - `believed_spoons` — Number, step 1, min 0, max 12 (tooltip carries anchors)
  - `actual_spoons` — Number, step 1, min 0, max 12
  - `overspend_note` — Input (optional free text for actual > believed)
- Bare integers by design (mirrors State Check `energy` convention) so overspend = actual − believed stays chartable.

## Plugin deploy (Personal vault)
- Target: `/home/baphled/vaults/Personal/.obsidian/plugins/tracker-engine/`
- Copied: `dist/main.js` (overwrote pre-existing older build), `manifest.json` (v0.1.0). `styles.css` not copied — **none exists in repo root or dist/** (widget ships no styles).
- Existing `data.json` (plugin settings) preserved untouched.
- **SHA256 verified identical** (dist vs deployed):
  `a7f11ee096a52ee305f7917116519ed8fb5e7e751e263e5a33c6e1ac718af5aa`

## HOME page edit (Personal vault)
- File: `/home/baphled/vaults/Personal/Home.md` (Ultimate Homepage, dataviewjs chip-bar)
- Exact pattern followed: same `sectionHeader` + `guard` + `getDashboardWidget("…")` block used by Today-lens widgets (today-board, inventory, to-log-complete).
- Edit (appended at end of `buildToday`, after the "State today" block, ~line 144):
  ```js
  // ── Spoons today (one cheap line) ──
  sectionHeader(el, "🥄 Spoons today");
  await guard(el, "Spoons today", async () => {
    const c = el.createEl("div");
    const w = app.plugins.plugins['tracker-engine'].getDashboardWidget("spoons-o-meter");
    if (w) await w.render(dv, c, {});
  });
  ```
- Widget name confirmed registered in `src/components/WidgetRegistry.js:189` (`registry.register('spoons-o-meter', …)`), present in deployed main.js.

## baphled vault undo
- Deleted `Class/🥄 Spoons Check.md` (was untracked in baphled's git repo — `??` status, so plain rm; git clean not needed).
- Removed `.obsidian/plugins/tracker-engine/` (main.js + manifest.json) — directory was **untracked** (`??`), no prior tracker-engine install existed in baphled's git history, so nothing to restore; the whole dir was newly written by the mistaken deploy. `data.json` did not exist there.
- No other spoons-related edits found in baphled: greps for `spoons-o-meter|SpoonsOMeter|type/spoons-check` across Home/`_config`/`widgets`/`templates`/`scripts` returned nothing; vault-wide "spoons" hits are pre-existing prose (PIP notes, playbooks, conversations) — untouched.
- baphled's other unrelated dirty git state (many M/D/?? entries from normal vault usage) was left alone.

## Caveats
1. `styles.css` not deployed — repo has none; if the widget needs CSS later, deploy script only handles main.js + manifest today.
2. Obsidian must be restarted / plugin reloaded in Personal vault to pick up the new main.js.
3. No `_config/trackers/type-spoons.md` tracker config created — per `coordination_store/audit-vault-discovery-reliance.md`, vault `_config` discovery is strictly additive; FileClass + engine-registered widget are sufficient. Add one only if wizard capture for spoons is wanted later.
4. Widget renders only when a note tagged `#type/spoons-check` exists for derivation; empty state handled by widget's own guard.

## Verification summary
- baphled: FileClass gone, plugin dir gone ✅
- Personal: FileClass exists ✅ · main.js SHA256 match ✅ · Home.md contains spoons-o-meter block at line ~149 ✅
