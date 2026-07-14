# Changelog

## Unreleased

### Changed

- EntryWriter now serialises canonical frontmatter with `tags:` as a YAML block list, keeps metadata ordering stable, and filters internal store keys (including coloned keys) out of frontmatter.
- `CascadeDefaults` now cascades `session_role`, including `session_role:options`, defaulting to `standalone` except for ABV re-vape flows, and clears dose amounts for `top-up` and `re-vape` roles.
- `CaptureForm.svelte` now makes route visibility depend on `session_role`, hiding amount fields for `top-up`/`re-vape` and toggling `load_id`/`load_origin` visibility for those roles.
- Added `RecentDosePickerField.svelte` for recent-cannabis-dose selection when `session_role` is `top-up` or `re-vape`, wiring the chosen dose into `load_id` and `load_origin`.
- `CaptureModal.svelte` and `EntryModal.js` now pass a `recentDoses` prop through to `CaptureForm` for testable recent-dose lookup.

### Verified

- 1606 tests passing across 94 files.
- Build produces all four outputs: ESM, CJS, IIFE, and plugin `main.js`.
