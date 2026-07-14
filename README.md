# obsidian-tracker-engine

A reusable, testable JavaScript engine for tracking habits, symptoms, medications, and other quantifiable personal data inside Obsidian. Extracted from customJS vault scripts into a standalone npm package, the engine powers Dataview-driven tracker notes with dashboard widgets, Templater scaffolding, and analytics — all without requiring an Obsidian plugin.

The package follows a layered architecture (Atoms → Components → Widgets → Adapters) where every Obsidian-specific call passes through injectable adapters. This means you can run the full test suite in plain Node.js with mock adapters, then deploy unchanged into your vault via the CustomJS community plugin.

## Features

- **Modular architecture** — four layers (atoms, adapters, components, widgets) with clear separation of concerns
- **Zero-Obsidian atoms** — pure functions and classes that never touch `app.*` or `require("obsidian")`, fully testable in Node.js
- **Constructor injection** — all Obsidian API access goes through three swappable adapters (`ObsidianAdapter`, `DataviewAdapter`, `FileSystemAdapter`)
- **Triple build output** — esbuild produces ESM (`.mjs`), CommonJS (`.cjs`), and IIFE (`.iife.js`) from a single source tree
- **Templater integration** — scaffold, wizard cascades, and helpers for building tracker note templates
- **Dashboard widgets** — composable units (`TodayWidget`, `InsightsWidget`, `CannabisCapWidget`, and more) assembled via a declarative `WidgetRegistry`
- **Analytics** — `WeeklyReview` for structured per-week data and `TrackerCapacity` for daily capacity readouts
- **1350+ tests** — Vitest + jsdom, with adapter contract tests ensuring mock fidelity

## Architecture

```mermaid
graph TD
    subgraph "Widget Layer"
        TW[TodayWidget]
        RW[RecentDaysWidget]
        IW[InsightsWidget]
        CCW[CannabisCapWidget]
        NEW[NewEntryButtonWidget]
        OBW[ObservationButtonWidget]
        CEW[ConfigEditorWidget]
        SEW[SettingsEditorWidget]
        TD[TrackerDashboard]
        WP[WidgetPreset]
    end

    subgraph "Component Layer"
        CS[ConfigStore]
        SS[SettingsStore]
        TQ[TrackerQueries]
        TF[TrackerFiles]
        TM[TrackerModals]
        FCR[FileClassReader]
        CTC[CapturedTableComponent]
        TFR[TrackerFieldRenderer]
        TV[TrackerView]
        WR[WidgetRegistry]
    end

    subgraph "Adapter Layer"
        OA[ObsidianAdapter]
        DA[DataviewAdapter]
        FSA[FileSystemAdapter]
    end

    subgraph "Atom Layer"
        CD[ConfigDefaults]
        TS[TrackerSchema]
        TFmt[TrackerFormat]
        TDt[TrackerDates]
        TDv[TrackerDerive]
        TC[TrackerCorrelations]
        TViz[TrackerViz]
    end

    TW --> CS
    RW --> TQ
    IW --> TDv
    CCW --> TDv
    TD --> WR
    WP --> WR

    CS --> CD
    CS --> DA
    CS --> FSA
    TQ --> DA
    TF --> FSA
    TM --> OA
    FCR --> FSA

    OA -->|"require('obsidian')"| Obsidian["Obsidian API"]
    DA -->|"dv.pages() / dv.current()"| Obsidian
    FSA -->|"app.vault / app.metadataCache"| Obsidian
```

Each layer depends only on the layers below it. Atoms are pure JavaScript with no framework dependency. Components compose atoms and accept adapters through their constructors. Widgets compose components to form full dashboard units. The three adapters (`ObsidianAdapter`, `DataviewAdapter`, `FileSystemAdapter`) wrap every Obsidian-specific API call, so the entire engine is testable outside Obsidian.

### Adapter Pattern

All adapter-backed components use constructor injection:

```js
// Real usage (inside Obsidian):
const fsAdapter = new FileSystemAdapter();
const dvAdapter = new DataviewAdapter(dv);
const configStore = new ConfigStore({ fsAdapter, dvAdapter });
await configStore.init();

// Test usage (plain Node.js):
const mockFs = new MockFileSystemAdapter({ "path/to/note.md": "---\ntag: test\n---\n" });
const mockDv = new MockDataviewAdapter({ pages: [mockPage] });
const configStore = new ConfigStore({ fsAdapter: mockFs, dvAdapter: mockDv });
await configStore.init();
```

This pattern means the engine can run in three contexts without code changes:

| Context | Adapter Source |
|---------|---------------|
| **Node.js tests** | Mock adapters with controlled data |
| **Obsidian customJS** | Real adapters wired to `require("obsidian")`, `app.*` |
| **Future Obsidian plugin** | Plugin provides its own adapter implementations |

## Installation

### As an npm package

```bash
npm install obsidian-tracker-engine
```

The `package.json` exports map resolves automatically:

```js
// ESM
import { TrackerDashboard, ConfigStore } from 'obsidian-tracker-engine';

// CommonJS
const { TrackerDashboard, ConfigStore } = require('obsidian-tracker-engine');
```

### As an IIFE in your vault

If you use the Obsidian CustomJS community plugin, copy the IIFE build into your vault's scripts folder:

```bash
cp dist/tracker-engine.iife.js /path/to/your/vault/scripts/tracker-engine/
```

The IIFE build exposes all exports on `window.TrackerEngine`:

```js
const { TrackerDashboard, ConfigDefaults } = window.TrackerEngine;
```

## Build

The project uses esbuild to produce three output formats from a single entry point:

```bash
npm run build
```

| Output | File | Format | Use Case |
|--------|------|--------|----------|
| ESM | `dist/tracker-engine.mjs` | ES modules | Bundlers, modern Node.js |
| CJS | `dist/tracker-engine.cjs` | CommonJS | Legacy Node.js, `require()` |
| IIFE | `dist/tracker-engine.iife.js` | Browser global (`TrackerEngine`) | Vault customJS scripts |

Source maps are included for all three outputs.

## Public API

### Atoms

Pure classes with no Obsidian dependency. These are the building blocks used by components and widgets.

| Export | Description |
|--------|-------------|
| `ConfigDefaults` | Fallback configuration values when no config note exists |
| `TrackerSchema` | Validation logic for the unified-log completion model (`requiredFor`, `isComplete`) |
| `TrackerFormat` | Display formatters (`fmtNum`, `fmtBool`, `linkEl`) and empty-state renderer |
| `TrackerDates` | Date operations (`todayISO`, `pageDateISO`, `lastNDays`) using local-frame keys |
| `TrackerDerive` | Date-map reductions and derived-value helpers (`dateMapSum`, `countByDate`) |
| `TrackerCorrelations` | Statistical correlation analysis (e.g. sleep × cannabis) |
| `TrackerViz` | Chart primitives (`miniBars`, `meter`, `badge`) for inline visualisation |

### Adapters

Injectable wrappers around Obsidian-specific APIs. Components accept these through their constructors.

| Export | Description |
|--------|-------------|
| `ObsidianAdapter` | Wraps `require("obsidian")`, `app.*`, `new Notice()` |
| `DataviewAdapter` | Wraps `dv.pages()`, `dv.current()`, `dv.fileLink()` |
| `FileSystemAdapter` | Wraps `app.vault.read/write`, `app.metadataCache`, `processFM` |

### Components

Compose atoms and optionally use adapters. These form the middle layer between raw data and dashboard widgets.

| Export | Description |
|--------|-------------|
| `ConfigStore` | Reads `#type/tracker-config` notes, merges with `ConfigDefaults` |
| `SettingsStore` | Reads the settings note and exposes global preferences |
| `TrackerQueries` | Dataview query boundary — all Dataview calls go through this adapter-backed component |
| `CapturedTableComponent` | Generic editable table renderer for tracker fields |
| `TrackerFiles` | File I/O operations (read, write, move) via `FileSystemAdapter` |
| `TrackerModals` | Modal dialog creation via `ObsidianAdapter` |
| `FileClassReader` | Metadata Menu field reader for sourcing option lists |
| `TrackerFieldRenderer` | Field-type to captured-table-row dispatch |
| `TrackerView` | Single-entry captured-table rendering |
| `WidgetRegistry` | Declarative widget name → class lookup for dashboard composition |

### Widgets

Full dashboard units composed from components and atoms. Registered with `WidgetRegistry` and rendered by `TrackerDashboard`.

| Export | Description |
|--------|-------------|
| `TodayWidget` | Today's tracker entries overview |
| `RecentDaysWidget` | Last N days summary with aggregated metrics |
| `InsightsWidget` | 10 cross-tracker insights (sleep×cannabis, cap projection, triggers, stack overlap, routines, wind-down×sleep, energy×sleep, DoW clustering, product effectiveness, cannabis trend) |
| `CannabisCapWidget` | Monthly capacity visualisation for cannabis tracking |
| `RecentDosesWidget` | 7-day cannabis dose mini-table (Date · Product · Dose · Device) |
| `NewEntryButtonWidget` | Quick-add button to create new tracker entries |
| `ObservationButtonWidget` | Button to add observation entries |
| `ConfigEditorWidget` | Renders config notes as editable tables |
| `SettingsEditorWidget` | Renders the settings note as editable preferences |
| `TrackerDashboard` | Composition engine that builds shared context and dispatches to named widgets |
| `WidgetPreset` | Factory that pre-registers all standard widgets into a `WidgetRegistry` |

### Analytics

Higher-level analysis engines that process tracker data into structured readouts.

| Export | Description |
|--------|-------------|
| `WeeklyReview` | Pure data engine for the dynamic Week lens — returns per-day arrays of actual, predicted, and future entries |
| `TrackerCapacity` | Derives a daily capacity and early-warning read from existing tracker signals (sleep, state, prior-day load) |

### Templater Helpers

Small utility functions for use inside Templater `<%* %>` and `<% %>` blocks.

| Export | Description |
|--------|-------------|
| `orBlank` | Returns `""` for null/undefined, otherwise the value as-is (cancellable prompt guard) |
| `pickOrBlank` | Variant of `orBlank` that picks a named property from an object |
| `withDefaultFirst` | Moves a default value to the front of a list for `tp.system.suggester` pre-selection |
| `intensityValue` | Extracts the leading integer from a labelled intensity scale string (e.g. `"3 - Moderate"` → `"3"`) |
| `energyValue` | Extracts the leading integer from a labelled energy scale string |
| `yamlList` | Renders an array as a YAML inline list string (e.g. `["a", "b"]`) |
| `createOptionsReader` | Creates an options reader function backed by `FileClassReader` with fallback to a default list |

### Templater Scaffold

| Export | Description |
|--------|-------------|
| `TrackerScaffold` | Abstracts Templater file preamble boilerplate — handles file rename, move, and deduplication for tracker templates |

### Templater Wizards

Interactive wizard cascades for Templater templates. Each accepts a `suggester` callback that decouples from `tp.system.suggester` for testability.

| Export | Description |
|--------|-------------|
| `CannabisCascade` | Wizard cascade logic for the Cannabis Dose Log — product → device/route/role/temp smart-default delegation |
| `SensationLoop` | Repeatable body-map sensation picker loop for structured `{ location, quality, intensity }` objects |
| `RecentDosePicker` | Queries recent cannabis dose notes and presents them via a suggester prompt |
| `StateCheckWizard` | Multi-mode wizard for the State Check template — dispatches between quick-state and effect check-in flows |
| `DerivedPrompt` | Shared derived-value prompt helpers for Caffeine, Exercise, and Alcohol log templates |

## Vault Integration

Six methods for integrating the engine into an Obsidian vault, depending on your setup.

### Method A: IIFE in CustomJS

Copy the IIFE build into your vault and load it via the CustomJS community plugin.

1. Build the package and copy the IIFE output:

```bash
npm run build
cp dist/tracker-engine.iife.js /path/to/vault/scripts/tracker-engine/
```

2. In your vault's `scripts/tracker-engine-loader.js`:

```js
// scripts/tracker-engine-loader.js
class TrackerEngineLoader {
  async init() {
    // The IIFE build exposes everything on window.TrackerEngine
    const { ConfigDefaults, TrackerDates, WidgetPreset, ConfigStore } = window.TrackerEngine;
    // Wire up real adapters and use the engine
  }
}
```

3. Register the loader in CustomJS settings and reference it in DataviewJS blocks:

```js
// In a DataviewJS block:
const engine = await cJS('TrackerEngineLoader');
const { todayISO } = window.TrackerEngine.TrackerDates;
dv.paragraph(todayISO());
```

### Method B: Compatibility Bridge

For vaults with existing tracker-base customJS scripts, the compatibility bridge provides backward-compatible `customJS.*` APIs backed by the new engine.

```js
// scripts/tracker-engine-compat-loader.js
class TrackerEngineCompat {
  async init() {
    // Bridges old customJS.trackerBase.* API calls to the new engine
    // Falls back to original tracker-base classes if the engine is unavailable
  }

  // Old API still works:
  // customJS.TrackerEngineCompat.configDefaults() → ConfigDefaults values
  // customJS.TrackerEngineCompat.trackerSchema("type/caffeine-log") → schema config
}
```

This means you can adopt the new engine incrementally — old templates continue to work while you migrate at your own pace.

### Method C: DataviewJS Blocks

Use the engine directly inside DataviewJS blocks after loading via CustomJS:

```js
const engine = await cJS('TrackerEngineLoader');
const { TrackerDashboard, WidgetPreset, FileSystemAdapter, DataviewAdapter, ConfigStore } = window.TrackerEngine;

const fsAdapter = new FileSystemAdapter();
const dvAdapter = new DataviewAdapter(dv);
const configStore = new ConfigStore({ fsAdapter, dvAdapter });
await configStore.init();

const registry = WidgetPreset.create();
const dashboard = new TrackerDashboard({
  widgetRegistry: registry,
  fsAdapter,
  dvAdapter,
  configStore,
  tag: '#type/daily-log',
});
await dashboard.render(dv, dv.current());
```

### Method D: Templater Templates

The engine's scaffold and wizards integrate directly into Templater templates. All wizards accept an injectable `suggester` callback:

```js
<%*
// Inside a Templater <%-* %> preamble block
const { CannabisCascade, TrackerScaffold, createOptionsReader } = window.TrackerEngine;

// The suggester callback wraps tp.system.suggester for testability
const suggester = (items, displayItems, prompt) =>
  tp.system.suggester(items, displayItems, false, prompt);

// Use the scaffold for file boilerplate
await TrackerScaffold.create(tp, {
  prefix: '🌿 Cannabis Dose Log',
  dest: 'Tracker/Cannabis',
});

// Use the wizard for interactive cascades
const cascade = new CannabisCascade({ suggester });
const product = await cascade.pickProduct();
const strain = await cascade.pickStrain(product);
-%>
```

### Method E: NPM + Build Tooling

If you use a bundler in your vault tooling:

```js
import {
  TrackerDashboard,
  WidgetPreset,
  FileSystemAdapter,
  DataviewAdapter,
  ConfigStore,
} from 'obsidian-tracker-engine';
```

The package exports map resolves automatically for both ESM and CommonJS consumers.

### Method F: Obsidian Plugin

The Tracker Engine ships as a native Obsidian community plugin (`tracker-engine`). This method provides a composable renderer, FileClass override patterns, a workspace dashboard, a picker registry, and a migration helper — all wired up automatically when the plugin loads.

#### Installation

1. Build the plugin output and deploy to your vault:

```bash
npm run build:plugin
VAULT_PATH=/path/to/vault bash scripts/deploy.sh
```

The build produces `dist/main.js` and copies both `dist/main.js` and `manifest.json` into your vault's `.obsidian/plugins/tracker-engine/` directory.

2. Preview the deployment without copying files:

```bash
VAULT_PATH=/path/to/vault bash scripts/deploy.sh --dry-run
```

3. Enable the plugin in Obsidian: **Settings → Community Plugins → Tracker Engine → Enable**.

When the plugin loads, it exposes the full engine on `window.TrackerEngine` (including a `plugin` reference for API access):

```js
const { plugin, ConfigStore, TrackerDashboard } = window.TrackerEngine;
```

#### Composable Renderer

The plugin provides `renderView(dv)`, which reads the current page's FileClass configuration and renders the appropriate tracker view with any declared overrides applied automatically.

Use it in any DataviewJS block:

```js
// In a DataviewJS block:
app.plugins.plugins['tracker-engine'].renderView(dv);
```

The composable renderer (`ComposableView`) resolves overrides from the page's FileClass `tracker.overrides` configuration, then delegates to `TrackerView.render()` with the resolved override functions.

#### FileClass Override Patterns

Override patterns let you customise tracker field behaviour through FileClass YAML configuration. The `OverridePatternResolver` translates these declarations into the override functions that `TrackerView.render()` expects. Four built-in patterns are available:

**1. derived-default** — Offers a derived value as the default choice when a field is unanswered.

```yaml
tracker:
  overrides:
    caffeine_score:
      pattern: derived-default
      derive: computeCaffeineScore
      source: caffeine_mg
```

When `caffeine_score` is blank, the resolver calls `computeCaffeineScore(page.caffeine_mg)` and presents the result as a default. The `source` field accepts a string (single field) or an array (multiple fields passed as an object).

**2. re-derive** — Re-computes a target field after editing a sibling field.

```yaml
tracker:
  overrides:
    caffeine_mg:
      pattern: re-derive
      compute: computeTotalCaffeine
      siblings:
        - coffee_count
        - tea_count
      target: caffeine_mg
```

After editing `caffeine_mg`, the resolver re-reads the sibling fields (`coffee_count`, `tea_count`), passes them to `computeTotalCaffeine`, and writes the result to the target field.

**3. cross-tracker-picker** — Multi-file picker from recent entries in another tracker.

```yaml
tracker:
  overrides:
    related_entry:
      pattern: cross-tracker-picker
      tag: "#type/cannabis-dose-log"
      days: 3
```

Queries `dv.pages("#type/cannabis-dose-log")`, filters to entries from the last 3 days, and presents them as a multi-select picker.

**4. external-picker** — Delegates to a function registered in the PickerRegistry.

```yaml
tracker:
  overrides:
    custom_field:
      pattern: external-picker
      pickerId: my-custom-picker
```

Looks up the registered picker function via `plugin.pickerRegistry.get('my-custom-picker')` and delegates entirely to it.

#### Workspace Dashboard

The plugin registers an `ExplorerView` workspace view (`tracker-engine-explorer`) with 4 lenses:

| Lens | Key | Description |
|------|-----|-------------|
| Reflect | `reflect` | Summary view for reviewing today's tracker data |
| History | `history` | Historical overview across recent days |
| Day | `day` | Detailed single-day view (deep-link via `jumpToDay(iso)`) |
| Week | `week` | Per-week breakdown with actual, predicted, and future entries |

Open the dashboard via the **Open Dashboard** command, or programmatically:

```js
const { workspace } = app;
const leaf = workspace.getRightLeaf(false);
await leaf.setViewState({ type: 'tracker-engine-explorer', active: true });
workspace.setActiveLeaf(leaf);
```

The `ExplorerLensAdapter` manages lens navigation and provides helpers for deep-linking:

```js
// Jump to a specific date in the Day lens
adapter.jumpToDay('2025-06-12');

// Pre-select a lens on mount
adapter.setExploreLens('week');
```

#### Picker Registry

The plugin exposes a `PickerRegistry` for registering custom picker functions used by the `external-picker` override pattern:

```js
const plugin = app.plugins.plugins['tracker-engine'];

// Register a custom picker
plugin.pickerRegistry.register('my-custom-picker', async (page, modals, fileClass, base) => {
  const choice = await modals.pickFrom(['Option A', 'Option B'], base.label);
  return { ...base, display: choice };
});
```

| Method | Returns | Description |
|--------|---------|-------------|
| `register(id, fn)` | `void` | Register a picker function under a unique ID. Throws if the ID is empty, `fn` is not a function, or the ID is already registered |
| `get(id)` | `Function \| undefined` | Retrieve a registered picker by ID |
| `has(id)` | `boolean` | Check whether a picker is registered under the given ID |
| `unregister(id)` | `void` | Remove a registered picker (no-op if not found) |
| `list()` | `string[]` | Return all registered picker IDs |

#### Commands

The plugin registers four commands accessible from the Obsidian command palette:

| Command | ID | Description |
|---------|----|-------------|
| New Entry | `new-tracker-entry` | Presents a tracker type picker and creates a new tracker note for today |
| Open Dashboard | `open-tracker-dashboard` | Opens the ExplorerView workspace view in the right sidebar |
| Rebuild Cache | `rebuild-tracker-cache` | Clears the FileClassReader cache and rebuilds tracker data |
| Create Tracker Type | `create-tracker-type` | Launches an interactive wizard to initialise a new tracker type |

#### Migration Helper

The plugin provides migration utilities for transitioning from old CustomJS view patterns to the new composable renderer.

```js
// Scan vault for old cJS().ClassName.render(dv) patterns
const plugin = app.plugins.plugins['tracker-engine'];
const blocks = await plugin.migrateViews();

// Dry run — preview changes without writing
const preview = await plugin.dryRun(paths);
```

| Function | Description |
|----------|-------------|
| `findOldViewBlocks(vault, paths)` | Scans vault content for old CustomJS view patterns. Returns match info with path, matched text, and inferred FileClass |
| `generateNewBlock(fileClass)` | Generates the replacement `app.plugins.plugins['tracker-engine'].renderView(dv)` call for a given FileClass |
| `migrateNote(vault, path, replacements)` | Replaces old blocks in a single vault note. Returns the number of replacements made |
| `dryRun(vault, paths)` | Returns a list of proposed changes without modifying any files |

## Development

### Setup

```bash
git clone <vault-repo-url>
cd vault/Projects/obsidian-tracker-engine
npm install
```

### Testing

```bash
npm test                # run once
npm run test:watch      # watch mode
npx vitest run --coverage  # with coverage report
```

All tests run in plain Node.js using mock adapters — no Obsidian installation required. 1350+ tests across 81 test files.

### Building

```bash
npm run build
```

Produces `dist/tracker-engine.{mjs,cjs,iife.js}` with source maps.

### Conventions

- **British English** throughout (colour, behaviour, centre, analyse — not color, behavior, center, analyze)
- **JSDoc `@ts-check`** on all public API surfaces (plain JavaScript, not TypeScript)
- **ESM modules** (`import`/`export`) in source — no CommonJS in `.js` files
- **esbuild** for bundling, **Vitest + jsdom** for testing
- **Single responsibility**: one class per file, one concern per class
- **Constructor injection**: all Obsidian dependencies are injected, never imported directly

## Project Status

This package is in active development as part of the [Tracker JS Package Extraction Plan](../../1.%20Projects/Personal%20Development/Plans/Tracker%20JS%20Package%20Extraction%20Plan.md). Current version: **0.1.0**.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the pull request process and [CHANGELOG.md](CHANGELOG.md) for the full history of changes.

## License

TBD
