# Config & Registry Registration Map

**Branch:** `refactor/three-layer-tracker-architecture`
**Date:** 2026-08-11
**Scope:** How tracker configs and registries are currently registered, wired, and where the user extension point lives/should live.

---

## TL;DR — Three-Layer Architecture (as-implemented)

The refactor established a clean declarative pipeline:

```
PERSONAL_TRACKER_DEFINITIONS (static map)
        +
DEFAULT_SETTINGS.trackerConfigs (4 generic shipping examples)
        ↓ (spread-merged in NoteTemplates.js → ALL_TRACKER_CONFIGS)
buildTemplates(ALL_TRACKER_CONFIGS)   ← TemplateBuilder.js (Layer 3)
        ↓ resolves named refs via:
        ├── BodySnippets registry        (Layer 2)  — body markdown generators
        └── SmartDefaultsRegistry        (Layer 2)  — dynamic form defaults
        ↓ produces:
NoteTemplates.TEMPLATES               (consumed by EntryWriter, NoteTemplates.getTemplate)
```

At **runtime**, plugin settings (`plugin.settings.trackerConfigs`) override the static defaults via `mergeSettings()` in `settings.js`. `ConfigStore` merges settings + `ConfigDefaults` (now empty `{}`) for dashboard/schema consumption. `SmartDefaultsRegistry` and `BodySnippets` are **module-level singletons** — no wiring at startup, they self-register on import.

---

## 1. `src/plugin/settings.js` — `trackerConfigs` (Layer 1)

**Path:** `src/plugin/settings.js`
**Key lines:** L37 (import), L72-130 (`trackerConfigs` in `DEFAULT_SETTINGS`), L153-180 (`mergeSettings`), L183-215 (`normaliseTrackerConfigs`), L224-244 (`loadSettings`)

### How `trackerConfigs` works

`DEFAULT_SETTINGS.trackerConfigs` (L72) is a **hardcoded object literal** frozen via `Object.freeze`. It contains **4 generic example trackers** only:
- `type/example-substance`
- `type/example-health-vital`
- `type/example-routine`
- `type/example-observation`

Each entry has core fields (`label`, `icon`, `folder`, `required`, `active`, `template`, `group`, `fileClassName`) plus **extended optional fields** consumed downstream by TemplateBuilder: `topicTag`, `timeField`, `bodySnippet`, `formDefaults`, `formSmartDefaults`, `formVisibility`, `fallbackFields`, `snippetOpts`, `bodyExtras`, `filenameMode`, `placeholderFields`.

### Shipping defaults

Shipping defaults are deliberately minimal (4 generic examples). The comment at L65-68 states: *"Generic example trackers only. Personal tracker definitions have been extracted to personal-tracker-definitions.js."*

### How `personal-tracker-definitions.js` feeds in

**Import at L37:**
```js
import { PERSONAL_TRACKER_DEFINITIONS } from "./capture/personal-tracker-definitions.js";
```

**Usage is narrow — NOT a merge into DEFAULT_SETTINGS.** `PERSONAL_TRACKER_DEFINITIONS` is used in `settings.js` only inside `normaliseTrackerConfigs()` (L183-215) for **legacy migration** of two specific tags (`type/self-care-tracker` → `type/self-care`, and `self-care/panic` icon/name correction). It is **spread** as a fallback base for those two migrations only.

The **actual merge of personal definitions into the config pool happens in `NoteTemplates.js`** (see §5 below), not in settings.js.

### `mergeSettings()` (L153-180)

Shallow-per-key deep merge: iterates saved keys, deep-merges object-typed values (`{...defaultVal, ...savedVal}`), primitives take saved value. **Critical:** `trackerConfigs` is object-typed, so saved user entries are spread over the 4 shipping defaults — user-added tracker keys survive upgrades, but individual tracker config objects are **shallow-merged** (user overrides individual fields, doesn't deep-merge nested objects like `formDefaults`).

### `loadSettings()` (L224-244)

`loadData()` → null/undefined → `{...DEFAULT_SETTINGS}`; otherwise `mergeSettings(DEFAULT_SETTINGS, normaliseTrackerConfigs(raw))`.

### Extension point

**Settings UI** (`SettingsTab.js` `_renderAddTrackerButton` at L958-988): "+ Add New Tracker" button prompts for a tag, creates a default config `{label, icon:'📋', folder:'', required:[], active:true, template:''}`, saves to `settings.trackerConfigs[tag]`. This is the current **user extension point** — but it's manual, UI-driven, and the resulting config only has core fields (no `bodySnippet`, `formSmartDefaults`, `fallbackFields`, etc.).

---

## 2. `src/plugin/capture/personal-tracker-definitions.js` (Layer 1)

**Path:** `src/plugin/capture/personal-tracker-definitions.js`
**Export shape:** Named export `PERSONAL_TRACKER_DEFINITIONS` — `Object<string, TrackerConfig>` keyed by tag.

**Config count:** **24 personal tracker configs** (87 `label:` occurrences across nested fallbackFields + top-level — 24 top-level entries confirmed by tag keys).

Full list of tags:
```
type/cannabis-dose-log, type/nicotine-log, type/caffeine-log, type/supplement-log,
type/prescription-order, type/observation-log, type/food-log, type/alcohol-log,
type/sleep, type/hydration-log, type/exercise-log, type/audhd-log,
type/state-check-log, type/morning-routine, type/energy-restoration,
type/night-routine, type/mental-floss, type/self-care, type/calorie-tracker,
type/quick-log, self-care/panic, type/financial-action, type/revenue-pipeline,
type/financial-review
```

### How consumed

1. **`settings.js`** — imported for legacy migration only (2 tags).
2. **`NoteTemplates.js`** — spread-merged with `DEFAULT_SETTINGS.trackerConfigs` into `ALL_TRACKER_CONFIGS`, then fed to `buildTemplates()`.

This is a **static data module** — no registry API, no runtime registration. It's a plain object literal exported at module load.

---

## 3. `src/plugin/capture/SmartDefaultsRegistry.js` (Layer 2)

**Path:** `src/plugin/capture/SmartDefaultsRegistry.js`

### Registry API

Module-level `Map<string, SmartDefaultsFn>` singleton (`_defaults`). Five exported functions:

| Function | Signature | Behaviour |
|---|---|---|
| `register(name, fn)` | `(string, Function) → void` | Validates name non-empty string + fn is function, sets in map |
| `get(name)` | `(string) → SmartDefaultsFn` | Throws with registered-names list if not found |
| `has(name)` | `(string) → boolean` | Non-throwing lookup |
| `list()` | `() → string[]` | Alphabetically sorted keys |
| `resolve(value)` | `(string\|Function\|undefined) → SmartDefaultsFn\|undefined` | String→get, function→passthrough, falsy→undefined |

### What's registered (pre-registered at module bottom)

3 smart-defaults functions, self-registered on import:
- `cannabisLastDose` — product + device from last cannabis entry
- `supplementLast` — supplement + unit from last supplement entry
- `foodLast` — item + recipe fields from last food entry

Each takes `(recentDoses, recentEntries)` and pulls via `recentEntries.mostRecent(tag)`.

### Wiring at startup

**No explicit startup wiring.** The registry self-registers via `register()` calls at the bottom of the module (executed on first import). The module is imported by `TemplateBuilder.js`, which is imported by `NoteTemplates.js` — so registration happens transitively whenever templates are needed.

`SmartDefaultsRegistry.resolve()` is called inside `TemplateBuilder.buildFormConfig()` to resolve the `formSmartDefaults` field (string name → function).

### Extension point

`register(name, fn)` is the extension API. A user/plugin could import and call `SmartDefaultsRegistry.register('myDefault', fn)` before template generation. **Currently no hook exists to do this from user space without touching core code** — there's no event/callback registration mechanism.

---

## 4. `src/plugin/capture/BodySnippets.js` (Layer 2)

**Path:** `src/plugin/capture/BodySnippets.js`

### Registry pattern

**Identical pattern to SmartDefaultsRegistry.** Module-level `Map<string, (title, opts?) => string>` singleton (`_snippets`). Exported API:

| Function | Signature | Behaviour |
|---|---|---|
| `register(name, fn)` | `(string, Function) → void` | Same validation as SmartDefaultsRegistry |
| `get(name)` | `(string) → Function` | Throws with registered-names list |
| `list()` | `() → string[]` | Sorted keys |
| `has(name)` | `(string) → boolean` | Non-throwing lookup |

*(No `resolve` helper — BodySnippets always uses string keys.)*

### What's registered (self-registered at module bottom)

5 body snippet generators:
- `observations` — standard body with Observations section + observation button
- `detail` — single detail heading (Observation Log), accepts `opts.detailHeading`/`opts.detailText`
- `cannabis` — cannabis body with edit-raw callout
- `sleep` — sleep body with safety-signals checklist callout
- `generic` — minimal composable renderer body

### Wiring

Same as SmartDefaultsRegistry — **self-registers on import**, no startup wiring. Consumed by:
- `TemplateBuilder.buildBody()` — resolves `cfg.bodySnippet` string → function, falls back to `generic`
- `NoteTemplates.js` — imports `BodySnippets.get('generic')` directly for fallback template

### Extension point

`register(name, fn)` — same gap as SmartDefaultsRegistry: no user-space hook.

---

## 5. `src/plugin/capture/TemplateBuilder.js` (Layer 3)

**Path:** `src/plugin/capture/TemplateBuilder.js`

### How it consumes trackerConfigs

**`buildTemplates(trackerConfigs)`** (L132-175) — the core generator. Takes an `Object<string, TrackerConfig>` keyed by tag, returns `Object<string, NoteTemplate>` keyed by **fileClassName with emoji stripped** (e.g. `"Cannabis Dose Log"`).

Per config entry, it:
1. Derives template key via `templateKey()` — strips leading non-alphanumeric from `fileClassName`
2. Builds `tags` array via `buildTags()` — `[tag, ...extraTags, 'type/tracker', topicTag?, ...extraTagsAfter]`. Health trackers (`substances`/`health-vitals`/`neurodivergent`/`observations` groups) auto-append `resources/health` when a `topicTag` is present.
3. Builds `body` generator via `buildBody(snippetName, snippetOpts, bodyExtras)` — resolves named snippet from BodySnippets, falls back to `generic`
4. Assembles `formConfig` via `buildFormConfig()` — resolves `formSmartDefaults` via SmartDefaultsRegistry
5. Copies `placeholderFields`, `fallbackFields`, `timeField` (defaults to `'consumed_time'`), `filenameMode`

### What it produces

`NoteTemplate` objects with shape: `{ titlePrefix, tags, placeholderFields, structuralFields, timeField, body, [filenameMode], [fallbackFields], [formConfig] }`.

### Dual paths

- **Dynamic:** `buildTemplates(ALL_TRACKER_CONFIGS)` called in `NoteTemplates.js` L55
- **Static oracle:** `export const TEMPLATES` (L190+) — hardcoded literal mirroring the original NoteTemplates for equivalence testing. **Note:** this static oracle also resolves `BodySnippets.get()` and `SmartDefaultsRegistry.get()` at module load (e.g. `body: BodySnippets.get('cannabis')`), so it's not fully static — it depends on registry state.

### Where NoteTemplates does the merge

**`src/plugin/capture/NoteTemplates.js` L55:**
```js
const ALL_TRACKER_CONFIGS = {
  ...DEFAULT_SETTINGS.trackerConfigs,        // 4 generic examples
  ...PERSONAL_TRACKER_DEFINITIONS,           // 24 personal configs
};
const TEMPLATES = buildTemplates(ALL_TRACKER_CONFIGS);
```

**This spread-merge is the single point where Layer 1 feeds Layer 3.** Personal definitions override shipping examples on key collision (spread order: personal last = wins).

`getTemplate(fileClassName, tag, trackerConfigs)` (L62) looks up by exact name, then emoji-stripped alias, then builds a generic fallback from the passed-in `trackerConfigs`.

---

## 6. `src/components/ConfigStore.js`

**Path:** `src/components/ConfigStore.js`

### How it discovers configs

**ConfigStore does NOT discover config notes from the vault.** It has **no file-system discovery, no tag+path filter, no `dv.pages()` call** (grep confirmed zero matches for `dv.pages`, `getFiles`, `tag.*path`, `discoverConfig`, `_resolveConfigPath`).

The memory note about `_resolveConfigPath()` with 3-tier path resolution describes a **prior version** — the current `ConfigStore` on this branch is a **pure in-memory merger**.

### What it actually does

Constructor takes `{trackerConfigs, defaults}`. `init()` merges:
1. Each entry from `opts.trackerConfigs` (from plugin settings) over `ConfigDefaults[tag]`
2. Any `ConfigDefaults` entries not present in settings

**`ConfigDefaults` is now an empty object `{}`** (`src/atoms/ConfigDefaults.js` — confirmed: `export const ConfigDefaults = {};`). So ConfigStore is effectively a **pass-through of plugin settings trackerConfigs** with field-level defaults (`label`, `icon`, `folder`, `required`, `active`, `template`).

### Merge priority

1. Plugin settings `trackerConfigs` (user-editable)
2. `ConfigDefaults` atom (empty — no fallback trackers)

### Directory-based discovery?

**No.** There is no tag+path-filter-based vault discovery in ConfigStore. The memory entity `ConfigStore-PathResolution-Design` and the `ConfigStore` entity's observations about `_resolveConfigPath()` and tag+path filtering describe a **different/earlier implementation** — the current code on `refactor/three-layer-tracker-architecture` has none of it. This is either a regression from the refactor or the memory describes an unmerged branch.

### API

`config(tag)`, `allConfigs()`, `tags()`, `isActive(tag)`, `requiredFor(tag)`, `isComplete(tag, page)`, `onChange(cb)`, `setConfig(tag, config)`, `deleteConfig(tag)`, `refresh()`, `destroy()`.

`setConfig`/`deleteConfig` write back to `this._settingsConfigs` (the settings object reference) for persistence. `deleteConfig` blocks deletion of `_builtinTags` (tags present at construction).

---

## 7. EngineInit wiring + main.js initialization order

**Path:** `src/EngineInit.js`, `src/plugin/main.js`

### EngineInit.init() order (L67-145)

1. **Adapters** — `FileSystemAdapter`, `DataviewAdapter`, `ObsidianAdapter`, `LocalisationAdapter` (i18n)
2. **SettingsStore** — reads `_config/tracker-settings.md` frontmatter via fsAdapter
3. **ConfigStore** — `new ConfigStore({trackerConfigs: opts.trackerConfigs || {}})` → `init()` (merges with empty ConfigDefaults)
4. **TrackerSchema** — delegates to ConfigStore
5. **WidgetPreset.create()** — widget registry
6. **TrackerDates** — pure helpers
7. **FileClassReader** — for Metadata-Menu lookups
8. **TrackerQueries, TrackerModals, TrackerFieldRenderer, CapturedTableComponent, TrackerView, TrackerDashboard**

**Key:** EngineInit does **not** import or initialise SmartDefaultsRegistry, BodySnippets, or TemplateBuilder. These are consumed only in the plugin capture layer (`NoteTemplates.js`), not in the engine core.

### main.js onload() order (L153+)

1. `this._settings = await this._loadSettings()` → calls `loadSettings(this)` from settings.js
2. `this._settingsStore = new Engine.SettingsStore(...)` → reads settings note
3. `FileClassReader` created with `trackerConfigs: this._settings?.trackerConfigs || DEFAULT_SETTINGS.trackerConfigs`
4. Commands, views, settings tab registered

**`trackerConfigs` is threaded through to:** FileClassReader (L175, 207, 288, 371), EntryModal (L317), listTrackers (L494), ConfigStore in dashboard widget (L897), dashboard deps (L962).

**SmartDefaultsRegistry/BodySnippets are never explicitly imported in main.js** — they come in transitively via `NoteTemplates.js` → `TemplateBuilder.js`.

---

## Extension Point Analysis

### Current user extension path (no core code changes)

1. **Settings UI** → "+ Add New Tracker" button → adds entry to `settings.trackerConfigs[tag]`
   - **Limitation:** Only core fields (label, icon, folder, required, active, template). No way to set `bodySnippet`, `formSmartDefaults`, `fallbackFields`, `formVisibility` via UI.
2. **Create Tracker Type command** (`src/plugin/commands/create-tracker.js`) — interactive Modal collecting name, emoji, folder, fields. **Skeleton/wizard** — writes a basic config.

### Gaps for full extensibility

| Need | Current state | Gap |
|---|---|---|
| Add tracker config with extended fields (bodySnippet, smartDefaults, fallbackFields) | Must edit `personal-tracker-definitions.js` or settings JSON directly | No UI, no vault-note-based discovery |
| Register custom BodySnippet | Must call `BodySnippets.register()` in core code | No user-space hook |
| Register custom SmartDefaults fn | Must call `SmartDefaultsRegistry.register()` in core code | No user-space hook |
| Discover configs from vault notes (`#type/tracker-config`) | Not implemented in ConfigStore (memory describes it but code doesn't have it) | Would need tag+path-filter discovery |
| Config survives plugin upgrade | `mergeSettings()` preserves user keys | ✅ Works for shallow field overrides |

### Cleanest extension point (for a user to add configs without touching core)

**The `ALL_TRACKER_CONFIGS` spread in `NoteTemplates.js` (L52-55)** is where a new config source would slot in. A vault-note-based discovery layer could feed an additional object into that spread. The registries (`BodySnippets.register`, `SmartDefaultsRegistry.register`) already have the right API — they just need a user-space invocation path (e.g. a plugin lifecycle hook or a convention-based auto-register).

---

## File Reference Summary

| File | Path | Role | Registration Pattern |
|---|---|---|---|
| settings.js | `src/plugin/settings.js` | Layer 1 defaults + merge | Hardcoded frozen object literal |
| personal-tracker-definitions.js | `src/plugin/capture/personal-tracker-definitions.js` | Layer 1 personal configs | Static named export (plain object) |
| SmartDefaultsRegistry.js | `src/plugin/capture/SmartDefaultsRegistry.js` | Layer 2 registry | Module-level Map + register/get/has/list/resolve, self-registers 3 fns |
| BodySnippets.js | `src/plugin/capture/BodySnippets.js` | Layer 2 registry | Module-level Map + register/get/has/list, self-registers 5 fns |
| TemplateBuilder.js | `src/plugin/capture/TemplateBuilder.js` | Layer 3 generator | Pure function `buildTemplates(configs)`, resolves Layer 2 by name |
| NoteTemplates.js | `src/plugin/capture/NoteTemplates.js` | Merge point + export | Spread-merge DEFAULTS + PERSONAL → buildTemplates |
| ConfigStore.js | `src/components/ConfigStore.js` | Runtime config access | In-memory merger (settings + empty ConfigDefaults), no vault discovery |
| ConfigDefaults.js | `src/atoms/ConfigDefaults.js` | Fallback defaults | **Empty object `{}`** |
| EngineInit.js | `src/EngineInit.js` | Engine bootstrap | 13-step init, threads trackerConfigs to ConfigStore |
| main.js | `src/plugin/main.js` | Plugin lifecycle | loadSettings → threads trackerConfigs everywhere |
| SettingsTab.js | `src/plugin/SettingsTab.js` | Settings UI | "+ Add New Tracker" button → settings.trackerConfigs[tag] |
| create-tracker.js | `src/plugin/commands/create-tracker.js` | Command wizard | Modal skeleton → basic config |

---

## Key Discrepancies vs Memory

1. **ConfigStore vault discovery:** Memory (`ConfigStore` entity + `ConfigStore-PathResolution-Design`) documents `_resolveConfigPath()` with 3-tier priority and tag+path-filter discovery. **Current code has none of this** — ConfigStore is a pure in-memory merger with no file-system access. Either the refactor removed it, or memory describes an unmerged design.
2. **ConfigDefaults:** Memory references ConfigDefaults with entries. **Current code: `export const ConfigDefaults = {};`** — emptied by the refactor; all real configs moved to `personal-tracker-definitions.js`.
