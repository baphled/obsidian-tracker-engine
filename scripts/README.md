# Scripts

## tracker-extract-json.py

Extracts personal tracker data from Obsidian daily notes for use with the
obsidian-tracker-plugin.

Key flags:

- `--format csv|tsv|json` — output format
- `--tags` — restrict extraction to specific tracker tags
- `--last-days` / `--last-entries` — limit the time range or number of entries
- `--check-completeness` — report gaps in the tracked data
- `--include-docs` — include documentation entries in the output

Note: includes a PyYAML sexagesimal workaround — YAML 1.1 parses times like
`12:50` as base-60 numbers (e.g. `12:50` → `770`), which the script corrects
so duration values are interpreted as intended.
