# Adapter Injection Pattern

## Purpose

The three adapters (`ObsidianAdapter`, `DataviewAdapter`, `FileSystemAdapter`) wrap
Obsidian-specific APIs behind injectable interfaces. This achieves two goals:

1. **Testability**: Components can be tested from Node.js using mock adapters
   (see `test/mocks/`), without requiring Obsidian or Dataview at runtime.
2. **Future-proofing**: When the engine graduates from customJS to an Obsidian
   plugin, the adapters are swapped out — the component layer never changes.

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        Widget Layer                              │
│  TodayWidget, InsightsWidget, ConfigEditorWidget, ...            │
└─────────────────────┬────────────────────────────────────────────┘
                      │ compose
┌──────────────────────▼───────────────────────────────────────────┐
│                     Component Layer                               │
│  ConfigStore, SettingsStore, TrackerView, CapturedTableComponent  │
│  TrackerFieldRenderer, WidgetRegistry                             │
└──────────────────────┬────────────────────────────────────────────┘
         ┌─────────────┼─────────────┐
         │             │             │
┌────────▼──────┐ ┌───▼────────┐ ┌──▼───────────┐
│ ObsidianAdapter│ │DataviewAdapter││FileSystemAdapter│
│               │ │              ││               │
│ new Notice()  │ │ dv.pages()   ││ app.vault.*   │
│ showModal()   │ │ dv.current() ││ read/write    │
│ TFile         │ │ fileLink()   ││ processFM     │
│ templater     │ │ paragraph()  ││ metadataCache │
└───────┬───────┘ └──────┬───────┘└───────┬───────┘
        │                │                │
        │      require("obsidian")        │
        └────────── global app ───────────┘
```

## Injection Pattern

All components accept adapters via **constructor injection**:

```js
// Real usage (in Obsidian):
const fsAdapter = new FileSystemAdapter();
const dvAdapter = new DataviewAdapter(dv);
const configStore = new ConfigStore({ fsAdapter, dvAdapter });
await configStore.init();

// Test usage (in Node.js):
const mockFs = new MockFileSystemAdapter({ "path/to/note.md": "---\ntag: test\n---\n" });
const mockDv = new MockDataviewAdapter({ pages: [mockPage] });
const configStore = new ConfigStore({ fsAdapter: mockFs, dvAdapter: mockDv });
await configStore.init();
```

## Adapter Roles

| Adapter | Wraps | Used By |
|---------|-------|---------|
| `ObsidianAdapter` | `require("obsidian")`, `app.*` | Widgets (notify), Modals |
| `DataviewAdapter` | `dv.pages()`, `dv.current()`, `dv.fileLink()` | TrackerQueries, ConfigStore |
| `FileSystemAdapter` | `app.vault`, `app.fileManager`, `app.metadataCache` | TrackerFiles, ConfigStore, SettingsStore, FileClassReader |

## Contract

Each adapter defines its methods via JSDoc `@typedef`. Mock adapters MUST implement
the same method signature. Tests validate that mock methods match the real adapter
interface (see `adapter contract test` in M5).

## Creating a New Adapter-backed Component

1. Define what Obsidian APIs the component needs
2. Pick which adapter(s) provide those APIs
3. Accept adapter(s) in constructor
4. Use adapter methods instead of direct `app.*` / `require()` calls
5. Write tests with mock adapters
6. The real adapters work unchanged when deployed to Obsidian
