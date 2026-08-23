# Widget & Component Registry Design (Design Sketch)

Branch: `feat/vault-trackers-path` — design only, no source changes.
Goal: a clean registration seam between built-in (generic) widgets and personal/external widgets, following the registry patterns already in the codebase. Minimal core surface; no plugin loading, marketplaces, or sandboxing.

## 1. Inventory — CORE vs PERSONAL

Verified against `src/index.js` exports and `src/plugin/main.js` `getDashboardWidget()` (~L790-910).

### CORE (generic — stay in engine)
| Widget | Notes |
|---|---|
| TodayWidget, RecentDaysWidget, TimelineWidget, DayOverviewWidget | generic day/list rendering (DayOverview currently takes a `doseLogReader` — see Phase 2 note) |
| TodayBoardWidget, WeeklyBoardWidget, MonthlyBoardWidget, YearlyBoardWidget | boards are structurally generic (review + viz driven) |
| InsightsWidget, ForecastWidget, StateComparisonWidget, WhatHelpedWidget | generic derive/queries based |
| IncompleteLogsWidget, ToLogCompleteWidget, QuickCaptureWidget, NewEntryButtonWidget, ObservationButtonWidget | generic capture/status |
| TrackerDashboard, TrackerDashboardWidget, ConfigEditorWidget, SettingsEditorWidget, WidgetPreset | core UI/settings |
| RecentDosesWidget | generic if reader is injected; currently cannabis-wired |
| InventoryWidget | arguably generic prescription/stock; keep CORE, dose-tag injected |

### PERSONAL (cannabis/sleep/AuDHD-specific — candidates to move out)
| Widget / module | Reason |
|---|---|
| CannabisCapWidget | cannabis cap logic + `cannabisCapGrams` setting |
| SleepCannabisCorrelationWidget | personal correlation |
| AuDHDLeverageWidget | AuDHD-specific |
| CapacityDashboardWidget, CapacityReadWidget | personal capacity model (`capacity_*` settings) |
| RecentDosesWidget (as currently wired) | cannabis dose log |
| CannabisDoseLogReader (`components/`) | cannabis tag coupling |
| CannabisDerive (`atoms/`) | cannabis derive fns |
| Analytics: WeeklyReview, MonthlyReview, YearlyReview, TrackerCapacity | personal review/capacity analytics feeding boards |
| Templater wizards: CannabisCascade, StateCheckWizard (+ sensation-loop, recent-dose-picker), DerivedPrompt (shared) | personal wizard cascades |
| Personal settings keys (`cannabisCapGrams`, `capacity_*`, `snapshot_*`, `weeklyReview_*`) in DEFAULT_SETTINGS | migrate with widgets |

(Note: some "personal analytics" are load-bearing for generic-looking boards — see Phase 3.)

## 2. Minimal registration seam — reuse `WidgetRegistry`

`src/components/WidgetRegistry.js` **already exists** (register/get/names/unregister/clear, parameterised `base:param` names). The problem is only that `plugin/main.js#getDashboardWidget()` bypasses it with a hardcoded `switch`.

Design:

- Extend `WidgetRegistry` registration to store **factory functions**, not bare classes, because every case in the switch is really "construct widget with shared deps": `registry.register('inventory', (deps) => new InventoryWidget({...deps}))`. Keep the existing class path working (if entry is a class, treat as zero-arg constructor) — one small addition, no new module needed.
- `getDashboardWidget(name)` becomes:
  1. lazily build `_dashboardDeps` (unchanged),
  2. `const factory = this._widgetRegistry.get(name); return factory ? factory(deps, this) : null;`
- Two registries, both instances of the same class:
  - `builtinWidgets(deps)` — a registration module in core registering generic widgets only.
  - `personalWidgets(deps)` — see §3.
- Same pattern for **views/components**: a `ViewRegistry` instance (reuse `WidgetRegistry` class; it is name→constructor generic already) for `TrackerView` and any custom item views registered via `registerView`. Registration happens in core init; external modules add theirs at startup.

This mirrors the established `SmartDefaultsRegistry`/`BodySnippets` module-Map pattern (register/get/has/list, self-register on import) but stays instance-based since deps must be injected.

## 3. Personal widgets move out

- Location: `src/personal/widgets.js` (single explicit registration module). Widget implementations can initially stay in their current files — the *registration* moves first, imports follow later.
- Shape:

  ```js
  // src/personal/widgets.js
  import { CannabisCapWidget, ... } from '../widgets/...';

  export function registerPersonalWidgets(registry) {
    registry.register('cannabis-cap', (d, plugin) => new CannabisCapWidget({...}));
    registry.register('sleep-cannabis-correlation', (d) => new d.Engine.SleepCannabisCorrelationWidget({...}));
    // ...
  }
  ```

- Startup: `main.js` (or `EngineInit`) does `registerBuiltinWidgets(registry); registerPersonalWidgets(registry);` — one import, one call.
- **Absent = graceful noop**: core only imports the registration function; if personal module is later excluded from a build (or emptied), `getDashboardWidget` returns `null` for personal names, exactly as unknown names do today. Dashboards already tolerate null widgets (SafeSection pattern). No errors, no fallback UI changes needed.

## 4. Component / view registration

- `ViewRegistry` (same `WidgetRegistry` class): core registers `TrackerView` under `VIEW_TYPE_TRACKER`; personal modules may register additional view types. `registerView` calls in plugin init read from the registry instead of hardcoding.
- Shared UI components (`SafeSection`, `DashboardSection`, `boardCard`, etc.) remain direct exports — they are libraries, not registrations. Only *name-dispatched* things (dashboard widgets, views) need registry indirection.

## 5. Phased migration (each phase shippable)

1. **Phase 1 — Registry-driven dispatch.** Extend `WidgetRegistry` to accept factories; move the existing `switch` cases verbatim into `registerBuiltinWidgets` (generic ones) + `registerPersonalWidgets` (personal ones). `getDashboardWidget` delegates to the registry. Behaviour identical; testable by asserting the same widget set resolves.
2. **Phase 2 — Decouple boards/personal analytics.** Inject review/capacity deps (WeeklyReview etc.) into board widgets via deps object rather than direct wiring; make DayOverview/TodayBoard's `doseLogReader` optional (null → skip that section). Lets generic boards work without personal analytics.
3. **Phase 3 — Extract personal module.** Move personal widget implementations + CannabisDoseLogReader/CannabisDerive + wizards into `src/personal/`; personal settings keys migrate to a personal settings seed (same pattern as `personal-tracker-definitions.js`). `index.js` keeps re-exports for the IIFE build but core (`main.js`, `EngineInit`) imports only the registration seam.
4. **Phase 4 — Zero personal references in core.** Grep gate: `main.js`, `index.js` (core sections), `EngineInit.js` contain no `Cannabis*`, `AuDHD*`, `Capacity*`, wizard imports. Optional: strip personal exports from the library build while keeping them in the personal vault build.

## 6. Not doing now

- No dynamic/vault-based widget loading or discovery (vault-note config discovery was deliberately removed 2026-08-17).
- No third-party plugin/marketplace loading, sandboxing, versioning, or semver compat checks.
- No new dependency injection framework — deps object passed to factories only.
- No UI for browsing/managing registrations.
- No per-widget enable/disable settings.
- No changes to WidgetLoader / vault shims beyond what registry dispatch replaces.
- No moving personal analytics until boards are decoupled (Phase 2 guards this).
