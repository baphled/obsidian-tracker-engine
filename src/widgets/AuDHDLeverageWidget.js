// @ts-check
/**
 * AuDHDLeverageWidget — the PAYOFF of the 🧩 AuDHD Log. The log captures discrete
 * trait moments split on `valence` (strength | strain); this widget turns that
 * pile of moments into LEVERAGE.
 *
 * Four sections, each self-contained (own try/catch):
 *   1. 💪 Strengths to repeat
 *   2. 🩹 Strains & what helps
 *   3. 🔁 Trigger patterns
 *   4. ⚖️ Push / pull
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

import { TAGS } from "../constants/tags.js";

export class AuDHDLeverageWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.queries — TrackerQueries-like (has safePagesByTag)
   * @param {Object} deps.format  — TrackerFormat-like (has isAnswered, isLinkValue, linkTarget)
   */
  constructor(deps) {
    /** @private */ this._queries = deps.queries;
    /** @private */ this._format = deps.format;
  }

  async render(dv, container, opts = {}) {
    const q = this._queries;
    const fmt = this._format;
    const root = container || dv.container;

    const SELF_TAG = TAGS.AHDH;
    const TRACKER_TAG = TAGS.TRACKER;

    // Source entries (cached, array-coerced). Empty on any failure.
    let entries = [];
    try {
      entries = q.safePagesByTag(dv, SELF_TAG) || [];
    } catch (err) {
      console.error("[audhd-leverage] could not read entries", err);
      entries = [];
    }

    const strengths = entries.filter((p) => this._valence(p) === "strength");
    const strains = entries.filter((p) => this._valence(p) === "strain");

    // ── Shared DOM helpers (mirror the capacity-dashboard board style) ───────
    const sectionHead = (text) => {
      const h = document.createElement("div");
      h.textContent = text;
      h.style.cssText = "font-weight: 700; margin: 14px 0 6px; font-size: 0.95em;";
      return h;
    };
    const muted = (text, mt = 4) => {
      const d = document.createElement("div");
      d.textContent = text;
      d.style.cssText = "font-size: 0.82em; color: var(--text-muted); margin-top: " + mt + "px;";
      return d;
    };
    const sparse = (text) => {
      const d = document.createElement("div");
      d.textContent = "· " + text;
      d.style.cssText = "font-size: 0.82em; color: var(--text-muted); font-style: italic; margin: 2px 0 4px;";
      return d;
    };
    const sectionFail = (name, err) => {
      console.error("[audhd-leverage:" + name + "]", err);
      const div = document.createElement("div");
      div.textContent = "⚠ " + name + " unavailable";
      div.style.cssText = "margin: 6px 0; font-size: 0.85em; opacity: 0.55; font-style: italic;";
      root.appendChild(div);
    };

    // Header + overall gate. With nothing logged at all, say so once and stop —
    // the three section gates each repeat a softer version for partial data.
    try {
      const head = document.createElement("div");
      head.textContent = "🧩 What's working & what to handle";
      head.style.cssText = "font-weight: 700; font-size: 1.0em; margin: 4px 0 2px;";
      root.appendChild(head);
      root.appendChild(muted(
        "From " + entries.length + " moment" + (entries.length === 1 ? "" : "s") + " logged — patterns sharpen as you log more.",
        2,
      ));
      if (!entries.length) {
        root.appendChild(sparse("No AuDHD moments logged yet — log a few strengths and strains and this fills in."));
        return;
      }
    } catch (err) {
      sectionFail("Header", err);
    }

    // ═══ 1. 💪 Strengths to repeat ════════════════════════════════════════════
    try {
      root.appendChild(sectionHead("💪 Strengths to repeat"));
      if (!strengths.length) {
        root.appendChild(sparse("No strengths logged yet — capture a flow / regulated moment to surface what enabled it."));
      } else {
        const byDomain = this._groupByDomain(strengths);
        const ul = document.createElement("ul");
        ul.style.cssText = "margin: 2px 0; padding-left: 18px;";
        for (const [domain, pages] of byDomain) {
          const enablers = this._conditionPhrases(pages, fmt);
          const li = document.createElement("li");
          li.style.cssText = "font-size: 0.88em; margin-bottom: 4px;";
          const strong = document.createElement("strong");
          strong.textContent = domain;
          li.appendChild(strong);
          const rest = document.createElement("span");
          rest.textContent = enablers.length
            ? " was a strength when: " + enablers.join("; ")
            : " was a strength (" + pages.length + "× — no enabling condition noted yet)";
          li.appendChild(rest);
          ul.appendChild(li);
        }
        root.appendChild(ul);
      }
    } catch (err) {
      sectionFail("Strengths", err);
    }

    // ═══ 2. 🩹 Strains & what helps ═══════════════════════════════════════════
    try {
      root.appendChild(sectionHead("🩹 Strains & what helps"));
      if (!strains.length) {
        root.appendChild(sparse("No strains logged yet — nothing to handle so far."));
      } else {
        const byDomain = this._groupByDomain(strains);
        const ul = document.createElement("ul");
        ul.style.cssText = "margin: 2px 0; padding-left: 18px;";
        for (const [domain, pages] of byDomain) {
          const helpers = this._conditionPhrases(pages, fmt);
          const li = document.createElement("li");
          li.style.cssText = "font-size: 0.88em; margin-bottom: 4px;";
          const strong = document.createElement("strong");
          strong.textContent = domain;
          li.appendChild(strong);
          const rest = document.createElement("span");
          rest.textContent = helpers.length
            ? " strain — helped / try: " + helpers.join("; ")
            : " strain (" + pages.length + "×) — no lever noted yet; jot what helped next time";
          li.appendChild(rest);
          ul.appendChild(li);
        }
        root.appendChild(ul);
      }
    } catch (err) {
      sectionFail("Strains", err);
    }

    // ═══ 3. 🔁 Trigger patterns ═══════════════════════════════════════════════
    try {
      root.appendChild(sectionHead("🔁 Trigger patterns"));

      // Resolve linked-trigger basename → page, so a cannabis dose can be grouped
      // by its `product` rather than the coarse type. Best-effort: any failure
      // falls back to type-only grouping.
      const pageByBasename = this._buildTrackerIndex(dv, q, TRACKER_TAG);

      // Tally per "trigger key" split by valence. Key = the dose product when the
      // link is a cannabis dose AND its product is cheaply readable, else the
      // tracker TYPE derived from the basename.
      const linked = entries.filter((p) => this._linkBasenames(p, fmt).length > 0);
      if (!linked.length) {
        root.appendChild(sparse(
          "No linked triggers yet (" + entries.length + " moment" + (entries.length === 1 ? "" : "s") + ", 0 linked) — link a dose / routine / state to a moment to see the pattern.",
        ));
      } else {
        const tally = new Map(); // key → { strength, strain, label }
        for (const p of entries) {
          const valence = this._valence(p);
          if (valence !== "strength" && valence !== "strain") continue;
          for (const base of this._linkBasenames(p, fmt)) {
            const k = this._triggerKey(base, pageByBasename, fmt);
            const cur = tally.get(k.key) || { strength: 0, strain: 0, label: k.label };
            cur[valence] += 1;
            tally.set(k.key, cur);
          }
        }

        // Render newest pattern first by total volume, strongest signal up top.
        const rows = Array.from(tally.values())
          .sort((a, b) => (b.strength + b.strain) - (a.strength + a.strain));
        const ul = document.createElement("ul");
        ul.style.cssText = "margin: 2px 0; padding-left: 18px;";
        for (const r of rows) {
          const li = document.createElement("li");
          li.style.cssText = "font-size: 0.88em; margin-bottom: 3px;";
          const parts = [];
          if (r.strain) parts.push(r.strain + " strain");
          if (r.strength) parts.push(r.strength + " strength");
          li.textContent = r.label + " → " + parts.join(" / ");
          ul.appendChild(li);
        }
        root.appendChild(ul);

        // Coverage note — flag thin linkage so the pattern isn't over-read.
        const covered = linked.length;
        const total = entries.length;
        if (covered < total) {
          root.appendChild(muted(
            "Based on " + covered + " of " + total + " moment" + (total === 1 ? "" : "s") + " that have a linked trigger — link more to sharpen this.",
          ));
        }
      }
    } catch (err) {
      sectionFail("Trigger patterns", err);
    }

    // ═══ 4. ⚖️ Push / Pull ════════════════════════════════════════════════════
    try {
      root.appendChild(sectionHead("⚖️ Push / pull — where one pole wins"));
      const pageByBasename = this._buildTrackerIndex(dv, q, TRACKER_TAG);

      // (a) Per-domain tug-of-war.
      const domainBalance = this._domainBalance(entries);
      if (!domainBalance.length) {
        root.appendChild(sparse("Not enough logged to read the push/pull yet."));
      } else {
        const ul = document.createElement("ul");
        ul.style.cssText = "margin: 2px 0; padding-left: 18px;";
        for (const b of domainBalance) {
          const li = document.createElement("li");
          li.style.cssText = "font-size: 0.88em; margin-bottom: 4px;";
          const strong = document.createElement("strong");
          strong.textContent = b.domain;
          li.appendChild(strong);
          const rest = document.createElement("span");
          rest.textContent = " — " + this._balancePhrase(b);
          li.appendChild(rest);
          ul.appendChild(li);
        }
        root.appendChild(ul);
      }

      // (b) Activate ⟷ settle, with mix-miss flags.
      const mix = this._activateSettleRead(entries, pageByBasename, fmt);
      if (mix.total > 0) {
        root.appendChild(muted("Activate (🍊 Boost) ⟷ settle (🫐 CBG):", 8));
        const ul2 = document.createElement("ul");
        ul2.style.cssText = "margin: 2px 0; padding-left: 18px;";
        for (const row of mix.rows) {
          const li = document.createElement("li");
          li.style.cssText = "font-size: 0.88em; margin-bottom: 3px;";
          const parts = [];
          if (row.strain) parts.push(row.strain + " strain");
          if (row.strength) parts.push(row.strength + " strength");
          li.textContent = row.label + " → " + parts.join(" / ");
          ul2.appendChild(li);
        }
        root.appendChild(ul2);
        if (mix.misses.length) {
          for (const m of mix.misses) root.appendChild(sparse(m));
        }
      } else {
        root.appendChild(muted(
          "Link a moment to a cannabis dose to see whether the activate/settle tool matched the intent.",
          6,
        ));
      }
    } catch (err) {
      sectionFail("Push / pull", err);
    }
  }

  // ── Push / pull synthesis ────────────────────────────────────────────────────

  _domainBalance(entries) {
    const m = new Map();
    for (const p of entries) {
      const v = this._valence(p);
      if (v !== "strength" && v !== "strain") continue;
      const d = this._domain(p);
      const cur = m.get(d) || { domain: d, strength: 0, strain: 0 };
      cur[v] += 1;
      m.set(d, cur);
    }
    return Array.from(m.values())
      .map((r) => ({ ...r, total: r.strength + r.strain, net: r.strength - r.strain }))
      .sort((a, b) => b.total - a.total);
  }

  _balancePhrase(b) {
    const counts = b.strength + " strength / " + b.strain + " strain";
    if (b.strength && b.strain) {
      if (b.net > 0) return "pulls to STRENGTH (" + counts + ") — repeat what enabled it";
      if (b.net < 0) return "pulls to STRAIN (" + counts + ") — the trait is overriding intent here";
      return "evenly split (" + counts + ") — timing/mix decides which way it tips";
    }
    if (b.strength) return "a strength so far (" + b.strength + "×) — protect the conditions";
    return "a strain so far (" + b.strain + "×) — the lever notes show what helps";
  }

  _activateSettleRead(entries, pageByBasename, fmt) {
    const axes = {
      activate: { label: "🍊 activate (Boost)", strength: 0, strain: 0 },
      settle: { label: "🫐 settle (CBG)", strength: 0, strain: 0 },
    };
    let total = 0;
    for (const p of entries) {
      const v = this._valence(p);
      if (v !== "strength" && v !== "strain") continue;
      for (const base of this._linkBasenames(p, fmt)) {
        const page = pageByBasename.get(base);
        const axis = this._productAxis(page);
        if (!axis) continue;
        axes[axis][v] += 1;
        total += 1;
      }
    }
    const rows = [];
    const misses = [];
    for (const key of ["activate", "settle"]) {
      const a = axes[key];
      if (a.strength + a.strain === 0) continue;
      rows.push(a);
      if (a.strain) {
        const want = key === "settle" ? "settle" : "activate";
        misses.push(
          "mix-miss: " + a.strain + "× strain while using the " + want + " tool — the mix didn't land that time (wrong tool for the intent, or it needed more than the dose).",
        );
      }
    }
    return { total, rows, misses };
  }

  _productAxis(page) {
    if (!page) return "";
    const product = this._answeredText(page.product) ? String(page.product).toLowerCase() : "";
    if (!product) return "";
    if (product.includes("boost") || product.includes("tangerine")) return "activate";
    if (product.includes("cbg") || product.includes("blackberry")) return "settle";
    return "";
  }

  // ── Field readers ──────────────────────────────────────────────────────────

  _valence(p) {
    const v = p && p.valence;
    return v === null || v === undefined ? "" : String(v).trim().toLowerCase();
  }

  _domain(p) {
    const d = p && p.domain;
    const s = d === null || d === undefined ? "" : String(d).trim();
    return s || "(no domain)";
  }

  _groupByDomain(pages) {
    const m = new Map();
    for (const p of pages) {
      const d = this._domain(p);
      if (!m.has(d)) m.set(d, []);
      m.get(d).push(p);
    }
    return new Map([...m.entries()].sort((a, b) => b[1].length - a[1].length));
  }

  _conditionPhrases(pages, fmt) {
    const out = [];
    const seen = new Set();
    for (const p of pages) {
      const lever = p && p.lever;
      if (fmt.isAnswered(lever)) {
        const s = String(lever).trim();
        const key = s.toLowerCase();
        if (s && !seen.has(key)) { seen.add(key); out.push(s); }
      }
    }
    for (const p of pages) {
      for (const base of this._linkBasenames(p, fmt)) {
        const short = this._shortName(base);
        const key = "link::" + short.toLowerCase();
        if (!seen.has(key)) { seen.add(key); out.push("linked: " + short); }
      }
    }
    return out;
  }

  _linkBasenames(p, fmt) {
    const raw = p && p.linked_trigger;
    let items;
    if (Array.isArray(raw)) items = raw;
    else if (fmt.isLinkValue(raw)) items = [raw];
    else items = [];
    return items
      .map((v) => fmt.linkTarget(v))
      .filter((s) => s && s.trim() !== "");
  }

  _shortName(base) {
    let s = String(base).replace(/\s*-\s*\d{4}-\d{2}-\d{2}\s*\d{0,4}\s*$/, "").trim();
    return s || String(base);
  }

  _buildTrackerIndex(dv, q, trackerTag) {
    const idx = new Map();
    try {
      const pages = q.safePagesByTag(dv, trackerTag) || [];
      for (const p of pages) {
        if (p && p.file && p.file.name) idx.set(String(p.file.name), p);
      }
    } catch (err) {
      console.warn("[audhd-leverage] tracker index unavailable; grouping by type only", err);
    }
    return idx;
  }

  _triggerKey(basename, pageByBasename, fmt) {
    const page = pageByBasename.get(basename);
    const type = this._typeFromPage(page) || this._typeFromBasename(basename);

    if (type === "cannabis-dose" && page && this._answeredText(page.product)) {
      const product = String(page.product).trim();
      return { key: "cannabis-dose::" + product.toLowerCase(), label: "🌿 " + product };
    }

    const emoji = this._typeEmoji(type);
    const label = type ? emoji + " " + type : emoji + " other";
    return { key: "type::" + (type || "other"), label };
  }

  _answeredText(v) {
    return v !== null && v !== undefined && String(v).trim() !== "";
  }

  _typeFromPage(page) {
    const tags = (page && page.file && Array.isArray(page.file.tags)) ? page.file.tags : [];
    const t = tags
      .map((x) => String(x).replace(/^#/, ""))
      .find((x) => /^type\/.*-log$/.test(x) && x !== "type/tracker");
    return t ? t.replace(/^type\//, "").replace(/-log$/, "") : "";
  }

  _typeFromBasename(basename) {
    const s = String(basename).toLowerCase();
    if (s.includes("cannabis")) return "cannabis-dose";
    if (s.includes("state check")) return "state-check";
    if (s.includes("nicotine")) return "nicotine";
    if (s.includes("routine")) return "routine";
    if (s.includes("food")) return "food";
    if (s.includes("observation")) return "observation";
    if (s.includes("supplement")) return "supplement";
    if (s.includes("sleep")) return "sleep";
    if (s.includes("caffeine")) return "caffeine";
    if (s.includes("alcohol")) return "alcohol";
    return "";
  }

  _typeEmoji(type) {
    const map = {
      "cannabis-dose": "🌿",
      "state-check": "📊",
      "state": "📊",
      "nicotine": "🚬",
      "food": "🍞",
      "observation": "📓",
      "routine": "🔁",
      "supplement": "💊",
      "sleep": "🛌",
      "caffeine": "☕",
      "alcohol": "🍷",
    };
    return map[type] || "•";
  }
}
