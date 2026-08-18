# phase1-jest-fix/output

## Summary

**Status: RESOLVED — no code changes required.**

## Root cause

`npx jest` reporting "126 failed suites / 0 tests run" was **not a harness regression**. This repo's test suite is a **Vitest** suite:

- `package.json` scripts: `"test": "vitest run --coverage"`; no jest dependency/script.
- `vitest.config.js` exists; no `jest.config.*` exists.
- 123 of 126 test files import `{ describe, it, expect } from 'vitest'` and use ESM `import` syntax.

Running `npx jest` (jest hoisted in the monorepo-wide `node_modules`, path `../../node_modules/jest-runtime`) executes the ESM test files with no matching transform, so **every** suite fails identically with:

```
SyntaxError: Cannot use import statement outside a module
```

The same worktree "ran 126 files / 2211 tests green earlier today" — that run was `npx vitest run`, not jest. Nothing was broken by the widget-registry refactor.

## Fix

Run the correct runner:

```
npx vitest run
```

**Result: 126 test files passed, 2211 tests passed** (10.2s duration). Zero source changes needed; git status unchanged.

## Files changed

None (worktree left exactly as found — no commits, no reverts, no cache clears).

## Recommendation

To prevent recurrence, `npx jest` should not be used in this worktree. Optional guard: add a root `jest.config.js` that fails fast with a clear message, or document "use `npm test` (vitest)" in the handoff.
