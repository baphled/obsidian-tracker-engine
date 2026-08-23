// @ts-check
/**
 * ContentHash — deterministic content hashing for cache-change detection.
 *
 * Two families of export:
 *   - `fnv1a` / `stableStringify` — the low-level primitives: a 32-bit FNV-1a
 *     hash over a string, and a key-order-insensitive stringification of any
 *     JSON-like value.
 *   - `contentHash` — the consumer-facing helper: hash a value's *content* so
 *     callers can detect whether data changed without re-rendering everything.
 *
 * Determinism contract: two values that are structurally equal — including
 * objects whose keys appear in a different insertion order — MUST produce the
 * same output. Array order IS significant. No hidden state: every call is pure.
 *
 * British English throughout.
 *
 * @module
 */

/**
 * FNV-1a 32-bit hash of a string.
 *
 * Reference vectors: fnv1a("") === 0x811c9dc5 (the offset basis),
 * fnv1a("a") === 0xe40c292c, fnv1a("hello") === 0x4f9f2cab.
 *
 * @param {string} str - Input string.
 * @returns {number} Unsigned 32-bit integer hash.
 */
export function fnv1a(str) {
  const s = String(str);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Key-order-insensitive stringification of a JSON-like value.
 *
 * Object keys are emitted in sorted order (recursively) so two structurally
 * equal objects stringify identically regardless of key insertion order.
 * Arrays keep their order. Values are tagged by type so that, for example,
 * the number 42, the string "42", null and undefined never collide.
 *
 * @param {any} value - Value to stringify.
 * @returns {string} Deterministic serialisation.
 */
export function stableStringify(value) {
  const seen = new Set();
  const ser = (v) => {
    if (v === null) return 'n;';
    if (v === undefined) return 'u;';
    switch (typeof v) {
      case 'number':
        return `#${Number.isFinite(v) ? v : String(v)};`;
      case 'boolean':
        return `b:${v};`;
      case 'string':
        return `s:${JSON.stringify(v)};`;
      case 'bigint':
        return `B:${v.toString()};`;
      case 'symbol':
      case 'function':
        return 'x;';
      default:
        break;
    }
    if (seen.has(v)) return 'c;';
    seen.add(v);
    if (Array.isArray(v)) {
      return `a[${v.map((x) => ser(x)).join(',')} ]`;
    }
    const keys = Object.keys(v).sort();
    const body = keys.map((k) => `${JSON.stringify(k)}:${ser(v[k])}`).join(',');
    return `o{${body}}`;
  };
  return ser(value);
}

/**
 * Deterministic content hash of a JSON-like value.
 *
 * `contentHash(v) === contentHash(w)` iff `stableStringify(v) ===
 * stableStringify(w)` — in particular, key-order-permuted objects hash equal
 * while changed values hash differently.
 *
 * @param {any} value - Value whose content should be hashed.
 * @returns {string} Stable hexadecimal digest of the value's content.
 */
export function contentHash(value) {
  return fnv1a(stableStringify(value)).toString(16);
}
