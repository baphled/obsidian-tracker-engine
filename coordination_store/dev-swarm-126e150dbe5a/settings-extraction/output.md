# Personal Settings Extraction — Output

Status: COMPLETE — all work was already present in the worktree from a prior round; verified, tests green, nothing to change.

## Files touched (uncommitted, branch feat/vault-trackers-path)
- `src/personal/settings.js` (new) — `PERSONAL_SETTINGS_SEED` (frozen), `PERSONAL_CANNABIS_PRODUCTS`, `seedPersonalSettings(base, userValues)`
- `src/plugin/settings.js` — personal keys removed from `DEFAULT_SETTINGS` (comment points to seed); `loadSettings()` paths call `seedPersonalConfigs(seedPersonalSettings(...))`
- `src/constants/thresholds.js` — personal constants removed (`CANNABIS_FLOWER_CAP_G`, `HEAVY_CANNABIS_DAY_G`, `DEFAULT_TDEE_KCAL`, `DEFAULT_WEIGHT_KG`, `CANNABIS_PRODUCTS`); `HEAVY_CANNABIS_THRESHOLD=12` kept as generic-safe
- `src/atoms/TrackerDerive.js` — `DEFAULT_WEIGHT_KG` now instance getter via `opts.defaultWeightKg` (generic 70 fallback)
- `src/plugin/main.js`, `src/plugin/ExplorerView.js` — pass `settings.defaultWeightKg` into derive deps
- `test/personal/settings.test.js` (new) — 7 tests: gap-fill, user-wins, undefined no-override, base not mutated, DEFAULT_SETTINGS/THRESHOLDS free of personal keys, products list
- Test updates: `test/plugin/settings.test.js`, `test/plugin/main.test.js`, `test/atoms/TrackerDerive.test.js`, `test/components/WidgetRegistry.test.js`

## Key inventory moved
cannabisCapGrams, cannabis_flower_cap_g, cannabis_oil_cap_ml, capacity_heavyCannabisDayG, capacity_shortSleepH, capacity_heavyCannabis, capacity_heavyNicotine, capacity_energyDip, capacity_historyDays, snapshot_tdee, snapshot_sleepThreshold, snapshot_hydrationMl, defaultWeightKg, weeklyReview_predWindowDays/predMinN/minEnergyDays/minSleepNights, plus CANNABIS_PRODUCTS list.

## Decisions
- Keys removed from DEFAULT_SETTINGS (not neutral-defaulted) — personal values have no meaningful generic default; ThresholdStore falls back to generic THRESHOLDS when absent.
- Personal threshold values reach analytics via existing `ThresholdStore.THRESHOLD_SETTINGS_MAP` reading seeded plugin settings — no analytics rewiring.

## Test results
`npm test` (Vitest): 127 files / 2229 tests, all passing. Nothing committed.
