# Spoons-o-Meter rework: planned vs actual + number stepper — 2026-08-18/19

## Commits (feat/spoons-o-meter)
- `3c602a4` feat(spoons): rework field semantics to planned vs actual spend
- `a807b5b` feat(capture): add −/+ stepper number-picker to number fields

## Task 1 — planned vs actual semantics
- `believed_spoons` → `planned_spoons` (morning, what you PLAN to spend). `_plannedFor` reads `planned_spoons` with legacy `believed_spoons` migration fallback; `read().believed` kept as alias.
- `actual_spoons` is now read DIRECTLY as the evening spend (was previously `believed − actual` remainder).
- `read()` returns: `planned`, `believed` (alias), `modelled`, `actualSpent`, `derivedSpent`, `spent`, `plannedDelta` (kinds `over-plan`/`under-plan` — "spent more/less than planned"), `capacityDelta` (kinds `over-capacity`/`spare-capacity`), `divergence` aliased to `capacityDelta`.
- Derived in-day estimates (energy decline + activity + masking load) are `provisional` and never trigger a flag; widget shows "⏳ Tracking ~N over/under plan (provisional)".
- Widget bars re-labelled: **Planned** / **Actual spent** / **Estimated capacity**; label column width 72→140px. 🌱 Restored and 📉 carry-over debt bars retained.
- FileClass `~/vaults/Personal/Class/🥄 Spoons Check.md` updated: `planned_spoons` / `actual_spoons` (Number 0-12), tooltips re-worded.
- Tracker definition `personal-tracker-definitions.js`: required `planned_spoons`; labels "Planned spoons to spend (0-12)" / "Actual spoons spent (0-12, evening)".

## Task 2 — stepper number-picker
- Generic in `src/plugin/capture/fields/numberField.js`: −/+ buttons around the input, clamping to range min/max, step-grid snapping, hold-to-repeat (pointerdown → 400ms delay → 120ms interval). Applies to ALL number fields, incl. Spoons Check 0-12.

## Verification
- Full vitest: **129 files / 2282 tests green** (SpoonsMeter+widget 46, numberField 14).
- Deployed `dist/main.js` (1,392,547 B) → `~/vaults/Personal/.obsidian/plugins/tracker-engine/main.js`; SHA256 `795ae3799fc527ac01fe4cdaf1765951ecad1f331134ec8bea452f75fdc2c2b8` matches dist exactly; `planned_spoons` present in bundle.
- `data.json` preserved byte-identical.

## Manual steps remaining
- Restart Obsidian / reload the tracker-engine plugin to load the new main.js.
- Legacy notes still carrying `believed_spoons` render via the fallback; re-capture under `planned_spoons` over time (Metadata Menu will offer the new field name).
