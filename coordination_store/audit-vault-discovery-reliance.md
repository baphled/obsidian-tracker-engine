# Audit: src/ reliance on `_config/` vault-discovery config

Date: 2026-08-18 · Branch: feat/vault-trackers-path

## Findings

### 1. `src/components/SettingsStore.js` — OPTIONAL, not relied upon
- Reads `_config/tracker-settings.md` only for **global preferences** (caps, prices, dashboard window).
- Falls back to bundled `DEFAULT_SETTINGS` when the note is absent; `init()` is wrapped in try/catch in `src/plugin/main.js:162-169` (sets `_settingsStore = null` on failure).
- **Verdict:** safe. Global prefs only; no tracker identity depends on it.

### 2. `src/components/ConfigStore.js` — vault layer is additive
- Vault discovery only runs when a `fileClassReader` is supplied; otherwise `{}` (headless-safe).
- Merge priority: settings `trackerConfigs` > FileClass `tracker:` blocks > `ConfigDefaults` (which is an **empty object** — see `src/atoms/ConfigDefaults.js`).
- Discovered tags are added, never required. `EngineInit.js` passes `trackerConfigs` from plugin settings and seeds personal configs into the FileClassReader fallback.
- **Verdict:** safe. Tracker identity flows from settings; vault layer is enrichment only.

### 3. `src/atoms/ConfigDefaults.js` — intentionally empty
- No bundled tracker definitions. No reliance.

### 4. `FileClassReader` emoji map — per-instance, no module cache
- `emojiByBaseName(trackerConfigs)` merges `ConfigDefaults` (empty) with supplied trackerConfigs; module-level cache removed in commit 2cdeb98. Personal emoji resolution comes from seeded configs on every construction path (`plugin/main.js:179,211,375`, `EngineInit.js:119`).
- **Verdict:** safe.

### 5. `ThresholdStore` — SettingsStore optional
- Reads thresholds from SettingsStore → plugin settings → defaults; all sources optional.

## Conclusion
No construction path in `src/` *requires* `_config/` vault notes. Vault discovery is strictly additive/enrichment; missing notes degrade gracefully to seeded personal configs from plugin settings. No changes required.
