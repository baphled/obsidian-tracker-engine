# Contributing

## Development Setup

```bash
# Clone the vault repo (this package lives inside it)
git clone <vault-repo-url>
cd vault/Projects/obsidian-tracker-engine

# Install dependencies
npm install

# Run tests
npm test              # run once
npm run test:watch    # watch mode

# Build
npm run build         # produces dist/tracker-engine.{mjs,cjs,iife}.js
```

## Architecture

```
src/
├── index.js           ← barrel / public API
├── atoms/             ← Pure classes, single responsibility, no Obsidian deps
├── adapters/          ← Injectable Obsidian API wrappers
├── components/        ← Compose atoms, may use adapters
└── widgets/           ← Full dashboard units, composed from components + atoms
```

### Layers

| Layer | Contract | Obsidian API? | Testable? |
|-------|----------|---------------|-----------|
| **Atoms** | Pure functions/classes, single responsibility | Never | ✅ Fully (Node.js) |
| **Components** | Compose atoms into UI patterns | Only via injected adapters | ✅ With mock adapters |
| **Widgets** | Full dashboard units | Via adapters | ✅ Integration tests |

### Adapter Pattern

Obsidian API calls go through injectable adapters:

```js
class MyComponent {
  constructor({ obsidianAdapter, dataviewAdapter, fsAdapter }) {
    this.obs = obsidianAdapter;
    this.dv = dataviewAdapter;
    this.fs = fsAdapter;
  }
}
```

This lets the package run in:
- **Node.js tests** — mock adapters provide controlled environments
- **Obsidian customJS** — real adapters wired to `require("obsidian")`, `app.*`
- **Future Obsidian plugin** — plugin provides its own adapter implementations

## Coding Conventions

- **British English** throughout (colour, behaviour, centre — not color, behavior, center)
- **JSDoc `@ts-check`** on all public API surfaces (but NOT TypeScript)
- **ESM modules** (`import`/`export`), no CommonJS in source
- **esbuild** for bundling, **Vitest + jsdom** for testing
- **Single responsibility**: one class ≈ one file ≈ one concern

## Testing

```bash
# Run all tests
npm test

# Run with coverage
npx vitest run --coverage

# Watch mode
npm run test:watch
```

All tests should pass before opening a PR. New features should include tests.

## Pull Request Process

1. Ensure tests pass and build succeeds
2. Update CHANGELOG.md with a description of your changes
3. Update the plan file at `1. Projects/Personal Development/Plans/Tracker JS Package Extraction Plan.md` if applicable
4. Bump version in `package.json` following [SemVer](https://semver.org/)

## Project Status

See the [extraction plan](../../1.%20Projects/Personal%20Development/Plans/Tracker%20JS%20Package%20Extraction%20Plan.md) for milestones and remaining work.
