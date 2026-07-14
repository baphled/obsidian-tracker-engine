// @ts-check
/**
 * Adapter Contract Test (M5) — verifies that every mock adapter implements
 * ALL public methods and getters from its corresponding real adapter.
 *
 * This prevents interface drift: if a new method is added to a real adapter
 * but forgotten in the mock, components tested with the mock will fail at
 * runtime in Obsidian.
 *
 * British English throughout.
 */
import { describe, it, expect } from 'vitest';
import { FileSystemAdapter } from '../../src/adapters/FileSystemAdapter.js';
import { ObsidianAdapter } from '../../src/adapters/ObsidianAdapter.js';
import { DataviewAdapter } from '../../src/adapters/DataviewAdapter.js';
import { MockFileSystemAdapter } from '../mocks/MockFileSystemAdapter.js';
import { MockObsidianAdapter } from '../mocks/MockObsidianAdapter.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';

/**
 * Known test-helper getters that mocks legitimately expose beyond the real adapter.
 */
const ALLOWED_EXTRA_GETTERS = new Set(['calls', 'notifications', 'paragraphs', 'headers', 'tables', 'lists']);

/**
 * Known convenience methods on mocks that aren't in the real adapter.
 */
const ALLOWED_EXTRA_METHODS = new Set(['readByPath']);

/**
 * Extract public (non-`_`-prefixed) method names and getter names from a
 * class prototype.
 * @param {Function} cls — constructor function (class)
 * @returns {{ methods: string[], getters: string[] }}
 */
function getPublicMembers(cls) {
  const proto = cls.prototype;
  if (!proto) return { methods: [], getters: [] };

  const own = Object.getOwnPropertyNames(proto);
  const methods = [];
  const getters = [];

  for (const key of own) {
    if (key === 'constructor') continue;
    if (key.startsWith('_')) continue; // private/test-helper — not part of contract

    const desc = Object.getOwnPropertyDescriptor(proto, key);
    if (desc && desc.get) {
      getters.push(key);
    } else if (typeof proto[key] === 'function') {
      methods.push(key);
    }
  }

  return { methods, getters };
}

/**
 * Assert that `mockCls` implements every public method and getter from `realCls`.
 * @param {string} label — human-readable adapter name
 * @param {Function} realCls — real adapter class
 * @param {Function} mockCls — mock adapter class
 */
function assertContract(label, realCls, mockCls) {
  const real = getPublicMembers(realCls);
  const mock = getPublicMembers(mockCls);

  describe(`${label} contract`, () => {
    it('mock implements all real methods', () => {
      const missing = real.methods.filter((m) => !mock.methods.includes(m));
      expect(missing, `Mock${label} missing methods: ${missing.join(', ')}`).toEqual([]);
    });

    it('mock implements all real getters', () => {
      const missing = real.getters.filter((g) => !mock.getters.includes(g));
      expect(missing, `Mock${label} missing getters: ${missing.join(', ')}`).toEqual([]);
    });

    it('mock has no missing or unexpected public methods', () => {
      const missing = real.methods.filter((m) => !mock.methods.includes(m));
      const extra = mock.methods.filter((m) => !real.methods.includes(m) && !ALLOWED_EXTRA_METHODS.has(m));
      const msg = [];
      if (missing.length) msg.push(`missing: ${missing.join(', ')}`);
      if (extra.length) msg.push(`unexpected: ${extra.join(', ')}`);
      expect(msg, `Mock${label} method mismatch: ${msg.join('; ')}`).toEqual([]);
    });

    it('mock has no unexpected public getters beyond allowed helpers', () => {
      const extra = mock.getters.filter((g) => !real.getters.includes(g) && !ALLOWED_EXTRA_GETTERS.has(g));
      expect(extra, `Mock${label} unexpected getters: ${extra.join(', ')}`).toEqual([]);
    });
  });
}

// ─── Run contracts ─────────────────────────────────────────────────────────

assertContract('FileSystemAdapter', FileSystemAdapter, MockFileSystemAdapter);
assertContract('ObsidianAdapter', ObsidianAdapter, MockObsidianAdapter);
assertContract('DataviewAdapter', DataviewAdapter, MockDataviewAdapter);

// ─── Bonus: verify mock method signatures use same parameter count ────────

describe('Adapter signature parity', () => {
  /** Get param count for all public methods (no `_` prefix). */
  function paramCounts(cls) {
    const proto = cls.prototype;
    if (!proto) return {};
    const counts = {};
    for (const key of Object.getOwnPropertyNames(proto)) {
      if (key === 'constructor' || key.startsWith('_')) continue;
      if (typeof proto[key] === 'function') {
        counts[key] = proto[key].length;
      }
    }
    return counts;
  }

  const pairs = [
    ['FileSystemAdapter', FileSystemAdapter, MockFileSystemAdapter],
    ['ObsidianAdapter', ObsidianAdapter, MockObsidianAdapter],
    ['DataviewAdapter', DataviewAdapter, MockDataviewAdapter],
  ];

  for (const [label, realCls, mockCls] of pairs) {
    it(`${label} method parameter counts match`, () => {
      const real = paramCounts(realCls);
      const mock = paramCounts(mockCls);

      for (const [method, count] of Object.entries(real)) {
        if (mock[method] === undefined) {
          continue; // Already reported by contract test
        }
        expect(
          mock[method],
          `${label}.${method} param count mismatch: real(${count}) vs mock(${mock[method]})`
        ).toBeGreaterThanOrEqual(count);
      }
    });
  }
});
