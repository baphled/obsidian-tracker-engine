# Changelog

## Unreleased

### Changed

- Weekly-board cannabis live-path fix: the deployed copy path was in `WeeklyBoardWidget` + `WeeklyReview`, and this note supersedes earlier fixes that missed the deployed copy. Missing cap now falls back to `60`, missing/blank pace falls back to `n/a`, and `monthPct` is recomputed from the fallback cap.
- Foundations day circles in `src/widgets/TodayBoardWidget.js` now behave as exact-day entry affordances: empty circles stay clickable, open the existing `openEntryModal` path with `fileClassName` plus `initialValues.date = iso`, and therefore seed the modal with the exact day from the clicked circle. Filled circles keep the hover/title convention (`${iso}: logged` or `${iso}: ${hours}h · quality: ...` when extras are available).
- `TrackerDerive` now keys its `dv.pages()` cache by the Dataview instance via a `WeakMap`, so cached results no longer leak across tests when mock `dv` objects are recreated. This fixes stale cross-test data and keeps the existing per-`dv` TTL cache behaviour intact.
- Fixed the captured-table number input modal crash: the runtime stack trace showed `NumberInputModal.onOpen` dereferencing `this._i18n.t(...)`, but `this` was the modal instance rather than `TrackerModals`. In `src/components/TrackerModals.js`, `askNumber()` now safely captures the outer `i18n`, falls back to `Cancel`, `Save`, and `Enter a number` when i18n is absent, and preserves translated behaviour when i18n is present. Added regression coverage in `test/components/TrackerModals.test.js` and verified the fix with `npm test` and `npm run build:plugin` before deployment to `/home/baphled/vaults/Personal/.obsidian/plugins/tracker-engine/`.
- EntryWriter now serialises canonical frontmatter with `tags:` as a YAML block list, keeps metadata ordering stable, and filters internal store keys (including coloned keys) out of frontmatter.
- `CascadeDefaults` now cascades `session_role`, including `session_role:options`, defaulting to `standalone` except for ABV re-vape flows, and clears dose amounts for `top-up` and `re-vape` roles.
- `CaptureForm.svelte` now makes route visibility depend on `session_role`, hiding amount fields for `top-up`/`re-vape` and toggling `load_id`/`load_origin` visibility for those roles.
- Added `RecentDosePickerField.svelte` for recent-cannabis-dose selection when `session_role` is `top-up` or `re-vape`, wiring the chosen dose into `load_id` and `load_origin`.
- `CaptureModal.svelte` and `EntryModal.js` now pass a `recentDoses` prop through to `CaptureForm` for testable recent-dose lookup.
- **Cannabis Dose Log — temperature field unification**: Unified 4 device-specific temperature fields (`pax_mode`, `craft_temp`, `crafty_temp`, `volcano_temp`) into a single `temp` field (free-text Input). See migration section below.

### Verified

- Verified with targeted Vitest coverage in `test/widgets/WeeklyBoardWidget.test.js` and `test/analytics/WeeklyReview.test.js`.
- Deployed the current plugin changes to the Personal Obsidian vault at `/home/baphled/vaults/Personal/.obsidian/plugins/tracker-engine/` after `npm run build:plugin`, `VAULT_PATH=/home/baphled/vaults/Personal bash scripts/deploy.sh --dry-run`, and `VAULT_PATH=/home/baphled/vaults/Personal bash scripts/deploy.sh`; verification confirmed `main.js` and `manifest.json` in the target plugin directory, and the build kept the pre-existing `WidgetLoader.js` direct-eval warning.
- Focused `test/widgets/TodayBoardWidget.test.js` passed (16 tests), including the empty-circle click path and filled-circle hover/title assertions.
- `test/plugin/capture/EntryModal.test.js` passed (39 tests), covering modal seeding through `initialValues`.
- `npm test` passed (106 files, 1932 tests, coverage 86.63% lines).
- The full suite still emitted pre-existing stderr diagnostics from unrelated resilience tests (for example `DayOverviewWidget`, `TrackerView`, `TrackerDashboard`, `RecentDosesWidget`, `ToLogCompleteWidget`, `CapturedTableComponent`, `TrackerViz`, and `CrossTrackerTimeline`); they remained outside this change scope and did not fail the run.
- Captured-table number input modal crash fix passed `npm test` and `npm run build:plugin` before deployment to `/home/baphled/vaults/Personal/.obsidian/plugins/tracker-engine/`.
- 1606 tests passing across 94 files.
- Build produces all four outputs: ESM, CJS, IIFE, and plugin `main.js`.

---

## Migration Guide

### Cannabis Dose Log — Temperature Field Unification

#### What changed

**FROM (4 mutually exclusive Select fields, one per device):**
| Device | Field | Type | Example value |
|--------|-------|------|---------------|
| PAX Mini | `pax_mode` | Select | `Green ~193°C` |
| S&B Craft+ | `craft_temp` | Select | `175°C` |
| S&B Crafty | `crafty_temp` | Select | `180°C — basic` |
| S&B Volcano | `volcano_temp` | Select | `210°C` |

**TO (1 free-text Input field, device-agnostic):**
| Field | Type | Accepts |
|-------|------|---------|
| `temp` | Input (free-text) | Any device-specific format |

#### Files changed

1. **Class/🌿 Cannabis Dose Log.md**
   - Removed: `pax_mode_field`, `craft_temp_field`, `crafty_temp_field`, `volcano_temp_field`
   - Added: `temp_field` (Input type) after `device_field`
   - Updated `fieldsOrder` to replace the 4 device-specific fields with `temp`
   - Updated body documentation

2. **templates/🌿 Cannabis Dose Log.md**
   - Removed: `PAX_MODES`, `CRAFT_TEMPS`, `CRAFTY_TEMPS` lists
   - Removed: `deviceTemp()` helper function
   - Removed: device-branched suggester cascade in temperature prompt
   - Simplified to: `tp.system.prompt("Temperature?")`
   - Replaced 4 frontmatter temp entries with: `temp: "<% temp %>"`

3. **Source files updated**
   - `src/templater/wizards/cannabis/cascade-logic.js`: Removed `pickTemp()` method and related option accessors (`paxModes`, `craftTemps`, `craftyTemps`); removed `INLINE_DEVICE_TEMP` map
   - `src/plugin/capture/CaptureForm.svelte`: Removed `DEVICE_TEMP_FIELD` map and `applyDeviceVisibility()` function
   - `src/atoms/TrackerDerive.js`: Updated `cannabisDeviceTempDefault()` JSDoc to reflect new schema

4. **Test files updated**
   - `test/plugin/capture/SvelteComponents.test.js`: Removed device-specific temperature field visibility assertions

5. **Existing notes migrated**
   - Batch-migrated 339 existing dose log notes
   - Copied non-empty temp values to new `temp` key
   - Removed all 4 old device-specific temp keys
   - 236 notes now have `temp` populated

#### Reason

Simplifies the schema, reduces field count from 4 to 1, and makes temperature a single free-text field regardless of device. Eliminates the device-branching logic in both the wizard and the form.

#### Impact — Dataview Query Updates Required

Any dataview queries or dashboard widgets referencing the old device-specific temperature fields need updating to use `temp` instead.

**Before (querying device-specific field):**
```dataview
TABLE pax_mode, craft_temp, crafty_temp, volcano_temp
FROM "Tracker/Cannabis"
WHERE file.name = this.file.name
```

**After:**
```dataview
TABLE temp
FROM "Tracker/Cannabis"
WHERE file.name = this.file.name
```

**Dashboard analytics using temperature in correlations:**
```dataview
TABLE device, temp, product
FROM "Tracker/Cannabis"
WHERE date >= 2026-01-01
SORT date DESC
```
