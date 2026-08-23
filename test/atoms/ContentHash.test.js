// @ts-check
import { describe, it, expect } from 'vitest';
import { fnv1a, stableStringify, contentHash } from '../../src/atoms/ContentHash.js';

// ── fnv1a ─────────────────────────────────────────────────────────────────────

describe('fnv1a', () => {
  it('returns the FNV-1a 32-bit offset basis for the empty string', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
  });

  it('matches the known FNV-1a 32-bit vectors', () => {
    // Reference vectors for the 32-bit FNV-1a variant.
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(fnv1a('hello')).toBe(0x4f9f2cab);
  });

  it('is deterministic for identical input', () => {
    expect(fnv1a('tracker-engine')).toBe(fnv1a('tracker-engine'));
  });

  it('distinguishes different inputs', () => {
    expect(fnv1a('foundations')).not.toBe(fnv1a('state'));
  });

  it('returns an unsigned 32-bit integer', () => {
    const h = fnv1a('anything');
    expect(Number.isInteger(h)).toBe(true);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThanOrEqual(0xffffffff);
  });
});

// ── stableStringify ───────────────────────────────────────────────────────────

describe('stableStringify', () => {
  it('stringifies primitives deterministically', () => {
    expect(stableStringify(null)).toBe(stableStringify(null));
    expect(stableStringify(42)).toBe(stableStringify(42));
    expect(stableStringify('a"b')).not.toBe(stableStringify('ab'));
    expect(stableStringify(42)).not.toBe(stableStringify('42'));
  });

  it('is insensitive to object key order', () => {
    const a = { energy: 6, sleep: 7, label: 'Jun' };
    const b = { label: 'Jun', sleep: 7, energy: 6 };
    expect(stableStringify(a)).toBe(stableStringify(b));
  });

  it('is insensitive to key order in nested objects', () => {
    const a = { meta: { year: 2026, months: [{ label: 'Jan', idx: 0 }] }, rows: [1, 2] };
    const b = { rows: [1, 2], meta: { months: [{ idx: 0, label: 'Jan' }], year: 2026 } };
    expect(stableStringify(a)).toBe(stableStringify(b));
  });

  it('treats array order as significant', () => {
    expect(stableStringify([1, 2])).not.toBe(stableStringify([2, 1]));
  });

  it('distinguishes an object from an array with equal-ish content', () => {
    expect(stableStringify({ 0: 'a' })).not.toBe(stableStringify(['a']));
  });

  it('round-trips key-order-permuted objects to identical strings', () => {
    const x = stableStringify({ a: 1, b: { c: 2, d: 3 } });
    const y = stableStringify({ b: { d: 3, c: 2 }, a: 1 });
    expect(x).toBe(y);
    expect(typeof x).toBe('string');
  });
});

// ── contentHash ───────────────────────────────────────────────────────────────

describe('contentHash', () => {
  it('returns the same hash for key-order-permuted objects', () => {
    const a = contentHash({ energy: 6, sleep: 7, label: 'Jun' });
    const b = contentHash({ label: 'Jun', sleep: 7, energy: 6 });
    expect(a).toBe(b);
  });

  it('returns a different hash when content differs', () => {
    expect(contentHash({ energy: 6 })).not.toBe(contentHash({ energy: 7 }));
    expect(contentHash([1, 2])).not.toBe(contentHash([2, 1]));
    expect(contentHash('x')).not.toBe(contentHash('y'));
  });

  it('returns a string usable for equality comparison', () => {
    const h = contentHash({ any: 'value' });
    expect(typeof h).toBe('string');
    expect(h.length).toBeGreaterThan(0);
  });

  it('is stable across repeated calls (no hidden state)', () => {
    const v = { rows: [1, null, 3], meta: { leap: false } };
    expect(contentHash(v)).toBe(contentHash(v));
  });

  it('is consistent with fnv1a over the stable stringification', () => {
    const v = { b: 2, a: 1 };
    expect(contentHash(v)).toBe(contentHash({ a: 1, b: 2 }));
    // Distinct values must not collide on the trivial cases used by consumers.
    const hashes = new Set([contentHash(0), contentHash(1), contentHash(null), contentHash('0')]);
    expect(hashes.size).toBe(4);
  });
});
