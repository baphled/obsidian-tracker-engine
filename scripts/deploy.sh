#!/usr/bin/env bash
# Deploy script — copies plugin build to Obsidian vault.
# Usage: VAULT_PATH=/path/to/vault bash scripts/deploy.sh [--dry-run]
set -euo pipefail

DRY_RUN=false
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=true
fi

VAULT_PATH="${VAULT_PATH:-}"
if [[ -z "$VAULT_PATH" ]]; then
  echo "ERROR: VAULT_PATH environment variable is required."
  echo "Usage: VAULT_PATH=/path/to/vault bash scripts/deploy.sh [--dry-run]"
  exit 1
fi

PLUGIN_DIR="$VAULT_PATH/.obsidian/plugins/tracker-engine"
MAIN_SRC="dist/main.js"
MANIFEST_SRC="manifest.json"

if [[ ! -f "$MAIN_SRC" ]]; then
  echo "ERROR: $MAIN_SRC not found. Run 'npm run build:plugin' first."
  exit 1
fi

if [[ ! -f "$MANIFEST_SRC" ]]; then
  echo "ERROR: $MANIFEST_SRC not found."
  exit 1
fi

if $DRY_RUN; then
  echo "[DRY RUN] Would create directory: $PLUGIN_DIR"
  echo "[DRY RUN] Would copy $MAIN_SRC → $PLUGIN_DIR/main.js"
  echo "[DRY RUN] Would copy $MANIFEST_SRC → $PLUGIN_DIR/manifest.json"
  # Check if files exist for hash comparison info
  if [[ -f "$PLUGIN_DIR/main.js" ]]; then
    echo "[DRY RUN] Note: $PLUGIN_DIR/main.js already exists"
  fi
  if [[ -f "$PLUGIN_DIR/manifest.json" ]]; then
    echo "[DRY RUN] Note: $PLUGIN_DIR/manifest.json already exists"
  fi
  exit 0
fi

mkdir -p "$PLUGIN_DIR"

# Copy with hash comparison: skip if identical
copy_if_changed() {
  local src="$1" dest="$2"
  if [[ -f "$dest" ]] && sha256sum "$src" | cut -d' ' -f1 | grep -q "$(sha256sum "$dest" | cut -d' ' -f1)"; then
    echo "Skipping $dest (identical)"
  else
    cp "$src" "$dest"
    echo "Copied $src → $dest"
  fi
}

copy_if_changed "$MAIN_SRC" "$PLUGIN_DIR/main.js"
copy_if_changed "$MANIFEST_SRC" "$PLUGIN_DIR/manifest.json"
echo "Deploy complete."
