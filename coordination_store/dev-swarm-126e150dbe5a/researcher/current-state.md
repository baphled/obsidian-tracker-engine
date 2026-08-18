# Current State — obsidian-tracker-engine isolation review

**Branch:** `feat/vault-trackers-path` (HEAD `7ca9943`, 2026-08-16). Prior branch `refactor/three-layer-tracker-architecture` still exists; worktree clean except 2 stashes (stash@{0}: half-finished personal-data-extraction refactor, pre-trackersPath-pivot).

## 1. Commits since 2026-08-13

- `cd2e9a9` (08-14) feat(settings): seed personal tracker configs into persisted settings
- `43baf1d` (08-14) refactor(config): route hardcoded personal paths through trackerConfigs
- `558861d` (08-14) fix(atoms): restore missing ContentHash and BoardCards atoms
- `17b263f` (08-14) feat(config-store): discover tracker config notes under `_config/trackers`
- `8e08fa2` (08-16) feat(config): centralise personal tracker configs vault-side via `_config/trackers` discovery
- `7ca9943` (08-16, HEAD) **refactor(settings): restore personal tracker configs to settings, drop vault-note discovery** — pivot! Vault-note discovery (`_config/trackers`) was ADDED then REVERTED in the same window. Current mechanism: `personal-tracker-definitions.js` (458 lines) is a **seed source only** — `seedPersonalConfigs()` (settings.js:352) seeds the 24 personal configs into persisted user settings on first load; engine never imports the definitions file at runtime.

## 2. Isolation surfaces DONE (verified)

- ✅ `src/plugin/capture/personal-tracker-definitions.js` — 458 lines, 24 configs, seeded via `seedPersonalConfigs()`.
- ✅ `src/plugin/settings.js` `DEFAULT_SETTINGS.trackerConfigs` — contains only 4 generic example trackers (type/example-*).
- ✅ `SmartDefaultsRegistry.js` + `BodySnippets.js` registries (self-registering singletons), `TemplateBuilder.js` generator pipeline (config-map from dev-swarm-423b7e4f0e1a still present and accurate).
- ✅ Duplicate maps eliminated (`FILECLASS_NAME_OVERRIDES`, nameOverrides x2, `deriveCategoryFromFolder`); picker now uses trackerConfigs lookup.
- ✅ `CANNABIS_TRACKER` constants removed from compat; `src/compat/TrackerDefinitions.js` reduced to 2 narrow identity helpers.
- ✅ Cannabis capture cascade isolated behind adapter seam: `CannabisCaptureAdapter.js` → `TrackerCaptureAdapters.js` (generic dispatch).
- ❌ **Extraction pipeline tracker-extract-json.py does NOT exist in repo** (no `.py` files outside node_modules). The prior swarm's note about CSV/TSV export is not reflected here — possibly on the stash or another branch. `git stash@{0}` = "half-finished personal-data-extraction refactor".

## 3. NOT yet isolated

### (a) Personal widgets/views in src/
- **src/widgets/**: heavily personal — `CannabisCapWidget.js`, `SleepCannabisCorrelationWidget.js`, `RecentDosesWidget.js`, `AuDHDLeverageWidget.js`, `InventoryWidget.js` (substance inventory), plus personal-specific boards: `TodayBoardWidget.js`, `WeeklyBoardWidget.js`, `MonthlyBoardWidget.js`, `YearlyBoardWidget.js`, `PhaseChecklistWidget.js`, `WhatHelpedWidget.js`, `ToLogCompleteWidget.js`, `StateComparisonWidget.js`, `DayOverviewWidget.js`, `DailyLogsWidget.js`, `ForecastWidget.js`, `InsightsWidget.js`, `CapacityDashboardWidget.js`/`CapacityReadWidget.js`, `ObservationButtonWidget.js`, `NewEntryButtonWidget.js`.
- **src/analytics/**: `CannabisCorrelation.js`, `CannabisReview.js`, `MonthlyReview.js`, `WeeklyReview.js`, `YearlyReview.js`, `TrackerCapacity.js` — all contain personal refs (cannabis/sleep/capacity).
- **src/atoms/**: `CannabisDerive.js`, `TrackerCorrelations.js`, `TrackerViz.js` (personal refs).
- **src/components/**: `CannabisDoseLogReader.js`, `CrossTrackerTimeline.js`, `DailySnapshot.js`, `ThresholdStore.js`, `SimpleRowView.js`, `SafeSection.js` (personal refs); `TrackerView.js`/`DashboardSection.js` are the custom view layer.
- **src/templater/wizards/**: `cannabis/cascade-logic.js`, `state-check/recent-dose-picker.js`, `shared/derived-prompt.js` — personal wizard logic.
- **Wiring**: `src/plugin/main.js` (e.g. L824, L834, L884 instantiates CannabisCapWidget, SleepCannabisCorrelationWidget) and `src/index.js` (L60, L83 export them) hardcode personal widget registration.

### (b) Personal settings embedded in DEFAULT_SETTINGS (src/plugin/settings.js)
- L69 `cannabisCapGrams: 28`
- L151–155 `capacity_shortSleepH`, `capacity_heavyCannabis`, `capacity_heavyNicotine`, `capacity_energyDip`, `capacity_historyDays`
- L158–160 `snapshot_tdee`, `snapshot_sleepThreshold`, `snapshot_hydrationMl`
- Plus `weeklyReview_*` params and `snapshot_*` thresholds sourced from `src/constants/thresholds.js` (also personal-flavoured).

### (c) Hardcoded personal references left in core src
Grep (cannabis|sleep|supplement|panic|vitals|food) hits ~68 non-test src files. Key core offenders beyond widgets/analytics:
- `src/constants/thresholds.js`, `src/constants/params.js`, `src/constants/tags.js` — personal threshold/tag constants.
- `src/plugin/capture/`: `CascadeDefaults.js`, `CannabisCaptureAdapter.js`, `TrackerCaptureAdapters.js`, `EntryModal.js` (recentDoses cannabis picker), `EntryWriter.js` (fileClassName examples), `NoteTemplates.js`, `BodySnippets.js` (personal snippet content), `OverrideBridge.js`, `RecentEntriesQuery.js`, `TrackerTypePicker.js`, `CascadeDefaults`, `personal-tracker-definitions.js` itself.
- `src/i18n/index.js` + `locales/en.json` — personal terms.
- `src/templater/scaffold/TrackerScaffold.js`, `src/plugin/ExploreLensBuilders.js`.

## 4. File-by-file gap list for vault extraction

Priority order (definitions already seeded → move seed source + registries vault-side → widgets/analytics → settings):

1. **Move seed source to vault**: `src/plugin/capture/personal-tracker-definitions.js` → vault note/`_config/trackers/*.json` consumed at seed time. (The `_config/trackers` discovery built 08-14→08-16 was reverted — revisit WHY it was dropped before re-attempting; likely persistence/merge issues.)
2. **Registries content**: personal entries in `SmartDefaultsRegistry.js` and `BodySnippets.js` → vault-side registry data, keep generic engine core.
3. **Settings keys**: extract `cannabisCapGrams`, `capacity_*`, `snapshot_*`, `weeklyReview_*` from DEFAULT_SETTINGS into per-tracker config or vault config; empty `constants/thresholds.js` personal values.
4. **Analytics**: `CannabisCorrelation.js`, `CannabisReview.js`, `WeeklyReview.js`, `MonthlyReview.js`, `YearlyReview.js`, `TrackerCapacity.js` → vault plugin/extension layer.
5. **Widgets (personal)**: CannabisCap, SleepCannabisCorrelation, RecentDoses, Inventory, AuDHDLeverage, TodayBoard, WeeklyBoard, MonthlyBoard, YearlyBoard, PhaseChecklist, WhatHelped, ToLogComplete, StateComparison, DayOverview, DailyLogs, Forecast, Insights, CapacityDashboard/CapacityRead, ObservationButton, NewEntryButton → vault layer; keep generic WidgetRegistry/WidgetLoader/ConfigEditor/SettingsEditor/QuickCapture/TrackerDashboard(Widget) as engine.
6. **Capture seams**: `CannabisCaptureAdapter.js`, `CascadeDefaults.js`, `wizards/cannabis/*`, `wizards/state-check/*`, `CannabisDoseLogReader.js`, `CannabisDerive.js` → vault, registered via the generic `TrackerCaptureAdapters` dispatch (seam already exists — good).
7. **Registration wiring**: strip hardcoded personal widget instantiation from `src/plugin/main.js` (~L820–890) and exports from `src/index.js` (L60, L83); replace with registry-driven loading.
8. **i18n/constants**: move personal strings from `locales/en.json`, `tags.js`, `params.js`, `thresholds.js`.
9. **Extraction pipeline**: tracker-extract-json.py missing from repo — check `git stash@{0}` and `refactor/three-layer-tracker-architecture` branch; restore or rebuild for CSV/TSV export.
10. **Reference**: `coordination_store/dev-swarm-423b7e4f0e1a/researcher/config-map.md` still present and accurate for the config/registry layer.
