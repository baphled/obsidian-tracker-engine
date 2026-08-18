# sleep-fileclass-fix/output — 2026-08-18

## Bug
Console warning: `[TrackerView] TrackerView: FileClass "Daily Sleep Tracker" has no readable fields (incomplete schema).`

## Root cause
TrackerView.js:78 emits the warning when `FileClassReader.fields()` returns {} for the FileClass.

`FileClassReader._resolveFile()` resolves a FileClass name to a vault file via three path attempts:
1. `Class/<fileClassName>.md` (exact)
2. `Class/<emoji> <baseName>.md` — emoji looked up from `emojiByBaseName(trackerConfigs)` (ConfigDefaults + trackerConfigs merged)
3. `Class/<baseName>.md`

The vault file is `Class/💤 Daily Sleep Tracker.md`. The name "Daily Sleep Tracker" (no emoji) resolves only via attempt 2, which requires the sleep tracker config (tag `type/sleep`, icon 💤, fileClassName "💤 Daily Sleep Tracker") to be in the merged config map. ConfigDefaults has NO personal trackers (they were split out to personal-tracker-definitions.js on this branch, seeded into settings via `seedPersonalConfigs()`), so the emoji lookup fails unless `trackerConfigs` is passed to FileClassReader.

The path used by dashboard/dataviewjs consumers is `EngineInit.init()` (src/EngineInit.js:104), which constructed the reader WITHOUT `trackerConfigs` — so personal FileClass names were unresolvable and fields() returned {}. (The plugin-side readers in src/plugin/main.js already pass `this._settings.trackerConfigs`, which is why settings-tab lookups worked.)

## Fix (smallest change)
src/EngineInit.js — pass the merged configs (ConfigStore's `allConfigs()` — settings + vault-discovered + ConfigDefaults) as `trackerConfigs` to the FileClassReader:

```js
const readerTrackerConfigs = {};
for (const [tag, cfg] of configStore.allConfigs()) readerTrackerConfigs[tag] = cfg;
const reader = new FileClassReader({ fsAdapter, trackerConfigs: readerTrackerConfigs });
```

## Files changed (this fix)
- src/EngineInit.js (only file changed for this bug; other dirty files in worktree are pre-existing from other queued work — MonthlyReview, WidgetRegistry, main.js widget registry, MonthlyBoardWidget)

## Tests
- Full suite: 126 files, 2211 tests, all pass.
- FileClassReader tests: 24/24 pass.

## Not done / out of scope
- Phase 1 registry-driven getDashboardWidget work (queued separately; note main.js already has partial widget-registry changes in the working tree from that effort).
- Changes left uncommitted as instructed.

## Gotchas
- FileClassReader caches resolved-null files in `_fileCache` per instance; a fresh reader instance is built per EngineInit.init() call, so no stale-cache concern after fix.
- Module-level `_emojiByBaseName` cache is keyed off first call's trackerConfigs; passing configs at construction avoids the empty-config cache being latched.
