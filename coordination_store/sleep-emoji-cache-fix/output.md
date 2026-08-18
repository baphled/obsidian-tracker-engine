# sleep-emoji-cache-fix — output

Date: 2026-08-18 · Branch: feat/vault-trackers-path · Commit: 2cdeb98

## Root cause (CONFIRMED)

`src/components/FileClassReader.js` had a module-level `_emojiByBaseName` cache built first-caller-wins. Any reader constructed before personal tracker configs were available (ConfigDefaults-only, e.g. module init or a dataviewjs context) latched a defaults-only emoji map. Later readers — even after commit c466199 passed `configStore.allConfigs()` into EngineInit's reader — re-used the poisoned map, so "Daily Sleep Tracker" never resolved to `Class/💤 Daily Sleep Tracker.md` → `_resolveFile()` returned null → `fields()` = {} → TrackerView warning "no readable fields (incomplete schema)".

Construction sites mapped:
- src/EngineInit.js:110 (fixed by c466199, still poisoned by cache)
- src/plugin/main.js:179, 211, 375 (always passed settings trackerConfigs — also poisoned once the cache latched defaults)
- tests: TrackerFieldRenderer/TrackerView/FileClassReader/ConfigStore tests

## Fix

`emojiByBaseName(trackerConfigs)` now derives a fresh map per call from the reader's own `trackerConfigs` merged over `ConfigDefaults` — no module-level cache, no global mutable state. `_customEmojiMap` (testing override via `setCustomEmojiMap`) and `clearEmojiCache()` retained; `clearEmojiCache` now only clears the custom map.

Files changed:
- src/components/FileClassReader.js
- test/components/FileClassReader.test.js (2 new tests)

## Seeded-settings verification

Vault settings at ~/.obsidian/plugins/tracker-engine/data.json are sandbox-blocked (unreadable). Verified instead via node + test: `seedPersonalConfigs(DEFAULT_SETTINGS).trackerConfigs` contains `type/sleep` with `icon: 💤`, `fileClassName: '💤 Daily Sleep Tracker'`, and a reader constructed with those seeded configs resolves `Class/💤 Daily Sleep Tracker.md` fields (restedness: Number). End-to-end test added.

## Regression tests added

1. Defaults-only reader constructed first, then a reader with sleep config → sleep config still resolves (would have failed pre-fix).
2. seedPersonalConfigs → reader end-to-end resolution test.

## Test results

Vitest: **126 files passed, 2213 tests passed** (was 2211, +2 new).

## Commit

`2cdeb98` fix(FileClassReader): remove module-level emoji map cache (trailers: AI-Generated-By: Opencode (claude-opus-4.5); Reviewed-By: Yomi Colledge <baphled@boodah.net>). No ai-commit.sh script existed in repo or FlowState; plain git commit used.

Note: unrelated pre-existing working-tree changes (MonthlyReview/MonthlyBoardWidget + tests) left uncommitted, untouched.

## Build artifacts (npm run build:plugin)

- dist/main.js (1,363,611 B) + dist/main.js.map — Obsidian plugin bundle
- dist/tracker-engine.cjs / .mjs / .iife.js (+ maps) — engine builds

## Deploy command (run manually — vault dirs sandbox-blocked)

```bash
cp dist/main.js manifest.json /home/baphled/vaults/baphled/.obsidian/plugins/tracker-engine/
```

Then reload Obsidian (or disable/enable the plugin). The warning should be gone.
