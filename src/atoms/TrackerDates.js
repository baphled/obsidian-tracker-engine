// @ts-check
import { TIMEOUTS } from "../constants/timeouts.js";

/**
 * TrackerDates — shared date / value parsing helpers.
 *
 * Invoke via:
 *   import { TrackerDates } from './TrackerDates.js';
 *   const td = new TrackerDates();
 *   const today = td.todayISO();
 *
 * British English: all helpers operate in LOCAL time, ISO format YYYY-MM-DD.
 * Date-strings are built from local calendar fields (getFullYear/getMonth/
 * getDate) — never toISOString(), which would emit UTC and drop "today" under
 * BST (UTC+1) in the 00:00–00:59 window. This keeps todayISO/daysAgoISO/
 * lastNDays in the SAME local frame as pageDateISO (Dataview file.day), so
 * windows and keys always agree.
 *
 * Contract:
 *   - todayISO / daysAgoISO always return a 10-char YYYY-MM-DD string.
 *   - pageDateISO returns null only when a date cannot be derived at all.
 *   - parseLeadingNum returns null for anything without a leading digit run.
 *
 * @module
 */
class TrackerDates {
  // YYYY-MM-DD for a Date, read off its LOCAL calendar fields (not UTC).
  _localISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  // YYYY-MM-DD for "today" in the user's local timezone.
  todayISO() {
    return this._localISO(new Date());
  }

  // YYYY-MM-DD for n days before today (n=0 → today, n=7 → a week ago).
  daysAgoISO(n) {
    return this._localISO(new Date(Date.now() - n * TIMEOUTS.ONE_DAY_MS));
  }

  // Extract YYYY-MM-DD from a Dataview page. Tries:
  //   1. p.file.day (Luxon DateTime — Dataview's parsed file date)
  //   2. p.created (frontmatter — string or Luxon DateTime)
  //   3. filename regex fallback (matches /YYYY-MM-DD/)
  // Returns null if no date can be derived.
  pageDateISO(p) {
    if (!p) return null;
    if (p.file && p.file.day) {
      try { return p.file.day.toISODate(); } catch (_) { /* ignore */ }
    }
    if (p.created) {
      try {
        if (typeof p.created === "string") return p.created.slice(0, 10);
        if (p.created.toISODate) return p.created.toISODate();
      } catch (_) { /* ignore */ }
    }
    if (p.file && p.file.name) {
      const m = String(p.file.name).match(/(\d{4}-\d{2}-\d{2})/);
      if (m) return m[1];
    }
    return null;
  }

  // Parse a leading integer from labelled scale strings:
  //   "3 — heavy" → 3, "not measured" → null, 42 → 42
  parseLeadingNum(value) {
    if (value === null || value === undefined) return null;
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    const s = String(value).trim();
    const m = s.match(/^(\d+)/);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    return Number.isNaN(n) ? null : n;
  }

  // Convert HH:mm (or HH:mm:ss) → minutes since midnight, for sorting.
  timeToMinutes(hhmm) {
    if (!hhmm) return Number.POSITIVE_INFINITY;
    const m = String(hhmm).match(/^(\d{1,2}):(\d{2})/);
    if (!m) return Number.POSITIVE_INFINITY;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  // Extract the entry time (HH:mm) from a Dataview page. Tries:
  //   1. page.dose_time — if non-null and matches /^\d{1,2}:\d{2}/, return first 5 chars
  //   2. page.consumed_time — same check
  //   3. page.check_time — same check
  //   4. Filename fallback — extract last 4 digits (HHmm), format as "HH:mm"
  // Returns null if no time can be derived.
  static entryTime(page) {
    if (!page) return null;
    const timeFields = [page.dose_time, page.consumed_time, page.check_time];
    for (const field of timeFields) {
      if (field != null && /^\d{1,2}:\d{2}/.test(String(field))) {
        return String(field).slice(0, 5);
      }
    }
    if (page.file && page.file.name) {
      const digits = String(page.file.name).match(/(\d{4})(?=\D|$)/g);
      if (digits && digits.length) {
        const last4 = digits[digits.length - 1];
        const hh = last4.slice(0, 2);
        const mm = last4.slice(2);
        const h = parseInt(hh, 10);
        const m = parseInt(mm, 10);
        if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
          return `${hh}:${mm}`;
        }
      }
    }
    return null;
  }

  // Format a span of minutes as "Xh Ym" or "Xm".
  fmtSpanMinutes(mins) {
    if (!Number.isFinite(mins) || mins < 0) return "—";
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m}m`;
    return `${h}h ${m}m`;
  }

  // Generate an array of YYYY-MM-DD strings for the last N days (oldest first).
  lastNDays(n, endISO) {
    const end = endISO || this.todayISO();
    const baseMs = Date.parse(end + "T00:00:00");
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      out.push(this._localISO(new Date(baseMs - i * TIMEOUTS.ONE_DAY_MS)));
    }
    return out;
  }

  /**
   * Allowance period ending on `cycleEndDay` (default 23), expressed in the
   * user's local ISO date frame.
   * @param {string} refISO
   * @param {number} [cycleEndDay=23]
   * @returns {{ start: string, end: string, label: string }}
   */
  allowancePeriod(refISO, cycleEndDay = 23) {
    const ref = typeof refISO === "string" && /^\d{4}-\d{2}-\d{2}$/.test(refISO)
      ? refISO
      : this.todayISO();
    const parsed = new Date(Date.parse(`${ref}T00:00:00`));
    if (Number.isNaN(parsed.getTime())) {
      return { start: ref, end: ref, label: ref };
    }

    const year = parsed.getFullYear();
    const month = parsed.getMonth();
    const day = parsed.getDate();
    const startDay = cycleEndDay + 1;

    const start = day > cycleEndDay
      ? this._localISO(new Date(year, month, startDay))
      : this._localISO(new Date(year, month - 1, startDay));
    const end = day > cycleEndDay
      ? this._localISO(new Date(year, month + 1, cycleEndDay))
      : this._localISO(new Date(year, month, cycleEndDay));

    const startDate = new Date(Date.parse(`${start}T00:00:00`));
    const endDate = new Date(Date.parse(`${end}T00:00:00`));
    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    const label = `${startDate.getDate()} ${months[startDate.getMonth()]} → ${endDate.getDate()} ${months[endDate.getMonth()]}`;

    return { start, end, label };
  }

  // Monday-start week boundary for the week CONTAINING `refISO`.
  weekStartISO(refISO) {
    const ref = refISO || this.todayISO();
    const d = new Date(Date.parse(ref + "T00:00:00"));
    const mondayOffset = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - mondayOffset);
    return this._localISO(d);
  }

  // Days until the next Sunday for the week CONTAINING `refISO`.
  daysUntilSunday(refISO) {
    const ref = refISO || this.todayISO();
    const jsDow = new Date(Date.parse(ref + "T00:00:00")).getDay();
    return jsDow === 0 ? 0 : 7 - jsDow;
  }

  // Consecutive-day streak ending at `todayISO`.
  streakEndingToday(daysSet, todayISO) {
    if (!daysSet || typeof daysSet.has !== "function" || !daysSet.size) return 0;
    let count = 0;
    let cursorMs = Date.parse(todayISO + "T00:00:00");
    if (!daysSet.has(this._localISO(new Date(cursorMs)))) cursorMs -= TIMEOUTS.ONE_DAY_MS;
    while (daysSet.has(this._localISO(new Date(cursorMs)))) {
      count++;
      cursorMs -= TIMEOUTS.ONE_DAY_MS;
    }
    return count;
  }

  // Seven filled (●) / empty (○) markers for the trailing week.
  last7Strip(daysSet, todayISO) {
    const out = [];
    const baseMs = Date.parse(todayISO + "T00:00:00");
    const has = (daysSet && typeof daysSet.has === "function")
      ? (iso) => daysSet.has(iso) : () => false;
    for (let i = 6; i >= 0; i--) {
      out.push(has(this._localISO(new Date(baseMs - i * TIMEOUTS.ONE_DAY_MS))) ? "●" : "○");
    }
    return out.join("");
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Home check-in helpers — ported from Home.md's inline block (L46–92) and
  // de-duplicated. These operate on ISO "YYYY-MM-DD" keys in the LOCAL frame
  // (same as todayISO/pageDateISO), NOT on Luxon DateTimes — the Home block
  // used `dv.date("today")` (Luxon); here the cursor is derived from
  // todayISO()/daysAgoISO(), so the helpers work in plain Node.js tests with
  // no Luxon dependency. They are grouped on TrackerDates (the date + page-
  // entry inspection atom) rather than TrackerDerive (which is the dv-driven
  // multi-tracker aggregation atom) because none of these need a `dv`.
  // ──────────────────────────────────────────────────────────────────────────

  /**
   * Does a Dataview page carry a given tag? Reads `p.file.etags` (which may be
   * a Luxon-style DataArray exposing `.values`, a plain array, or null).
   * Static: no instance state required.
   *
   * @param {Object} p - Dataview page object.
   * @param {string} tag - Tag including leading "#".
   * @returns {boolean}
   */
  static hasTag(p, tag) {
    if (!p || !p.file || !tag) return false;
    const raw = p.file.etags;
    // Dataview exposes etags as a DataArray whose `.values` is the underlying
    // array; a plain JS array also has a `.values` (the iterator FUNCTION), so
    // guard on Array.isArray to avoid grabbing the function. This makes the
    // helper robust for plain arrays AND Luxon-style DataArrays (the original
    // Home.md version relied on Dataview always returning a DataArray).
    const etags = (raw && Array.isArray(raw.values)) ? raw.values : raw;
    if (!etags) return false;
    try { return Array.from(etags).includes(tag); } catch (_) { return false; }
  }

  /**
   * Reduce a pages collection to a Set of ISO date strings (one per page that
   * has a derivable date). Replaces Home.md's `dayISOSet` (which read
   * `p.file.day?.toISODate()` directly); this version goes through pageDateISO
   * so it also covers `created` and filename-dated entries.
   *
   * @param {Array<Object>|Object} pages - Dataview pages (array or iterable).
   * @returns {Set<string>} ISO date keys.
   */
  dayISOSet(pages) {
    const out = new Set();
    if (!pages) return out;
    try {
      for (const p of pages) {
        const iso = this.pageDateISO(p);
        if (iso) out.add(iso);
      }
    } catch (_) { /* non-iterable input → empty set */ }
    return out;
  }

  /**
   * Consecutive-day streak ending at TODAY. Zero-arg convenience over
   * streakEndingToday(daysSet, todayISO) so Home widgets don't have to thread
   * todayISO through. Matches Home.md's `streak(daysSet)` exactly.
   *
   * @param {Set<string>} daysSet
   * @returns {number}
   */
  streak(daysSet) {
    return this.streakEndingToday(daysSet, this.todayISO());
  }

  /**
   * Was any entry logged today? Matches Home.md's `loggedToday`.
   *
   * @param {Set<string>} daysSet
   * @returns {boolean}
   */
  loggedToday(daysSet) {
    return !!(daysSet && typeof daysSet.has === "function" && daysSet.has(this.todayISO()));
  }

  /**
   * Is a tracker logged for its "current" day? Sleep logs cover the night
   * BEFORE you wake, so a `nightBefore: true` tracker checks yesterday's date;
   * everything else checks today. Matches Home.md's `isLogged`.
   *
   * @param {{ nightBefore?: boolean }} tracker - Tracker descriptor.
   * @param {Set<string>} daysSet
   * @returns {boolean}
   */
  isLogged(tracker, daysSet) {
    if (!daysSet || typeof daysSet.has !== "function") return false;
    const key = tracker && tracker.nightBefore ? this.daysAgoISO(1) : this.todayISO();
    return daysSet.has(key);
  }

  /**
   * Info about the most recent entry in a pages collection: how many days ago
   * it was (`days: null` when there are no dated entries). Replaces Home.md's
   * `lastDayInfo`, which used Luxon `today.diff(file.day, "days")` and the
   * Dataview chained `.where().sort().limit()` API. This version takes a plain
   * array and computes the day-gap from epoch-ms at LOCAL midnight (no Luxon).
   *
   * @param {Array<Object>} pages
   * @returns {{ days: number|null }}
   */
  lastDayInfo(pages) {
    if (!pages) return { days: null };
    let latestISO = null;
    try {
      for (const p of pages) {
        const iso = this.pageDateISO(p);
        if (iso && (latestISO === null || iso > latestISO)) latestISO = iso;
      }
    } catch (_) { /* non-iterable → no latest */ }
    if (latestISO === null) return { days: null };
    const todayMs = Date.parse(this.todayISO() + "T00:00:00");
    const latestMs = Date.parse(latestISO + "T00:00:00");
    if (!Number.isFinite(todayMs) || !Number.isFinite(latestMs)) return { days: null };
    return { days: Math.round((todayMs - latestMs) / TIMEOUTS.ONE_DAY_MS) };
  }

  /**
   * Human label for a lastDayInfo result. Matches Home.md's `lastLabel`.
   *
   * @param {{ days: number|null }} info
   * @returns {string} "never" | "today" | "yesterday" | "Nd ago"
   */
  lastLabel(info) {
    if (!info || info.days === null || info.days === undefined) return "never";
    if (info.days === 0) return "today";
    if (info.days === 1) return "yesterday";
    return `${info.days}d ago`;
  }

  /**
   * Count entries whose date is on or after `startISO`. Replaces Home.md's
   * `countInRange` (which used the Dataview chained `.where()` API); this
   * version takes a plain array and filters via pageDateISO.
   *
   * @param {Array<Object>} pages
   * @param {string} startISO - Inclusive lower bound "YYYY-MM-DD".
   * @returns {number}
   */
  countInRange(pages, startISO) {
    if (!pages || !startISO) return 0;
    let count = 0;
    try {
      for (const p of pages) {
        const iso = this.pageDateISO(p);
        if (iso && iso >= startISO) count++;
      }
    } catch (_) { /* non-iterable → 0 */ }
    return count;
  }
}

export { TrackerDates };
