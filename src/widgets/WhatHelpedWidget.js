// @ts-check
/**
 * WhatHelpedWidget — the "🧭 What's helped before" suggestion engine (v1).
 *
 * Aggregates State(before) + intent → action → State(after) triplets (from
 * TrackerDerive.stateActionTriplets) into honest, EVIDENCE-GATED "what's
 * helped" lines on the decoupled state→action→state model.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

export class WhatHelpedWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.derive — TrackerDerive-like (has stateActionTriplets)
   */
  constructor(deps) {
    /** @private */ this._derive = deps.derive;
  }

  // opts = { actionWindowH=2, afterWindowH=3, minObs=3 } (all optional).
  async render(dv, container, opts) {
    opts = opts || {};
    const derive = this._derive;

    const MIN_OBS = Number.isFinite(opts.minObs) ? opts.minObs : 3;

    // Intent taxonomy. Calming intents move DOWN the dysregulation ladder, so
    // their success is cleanly measurable as "deltaState < 0". Activating
    // intents are NOT measured by the ladder — shown descriptively only.
    const CALMING = new Set([
      "chill out", "wind down", "settle / ground", "ease overwhelm",
    ]);
    const ACTIVATING = new Set([
      "focus", "get moving / activate",
    ]);

    const root = document.createElement("div");
    root.style.cssText = "margin: 8px 0;";

    // Reconstruct triplets (each source tag queried once inside derive).
    const triplets = derive.stateActionTriplets(dv, {
      actionWindowH: Number.isFinite(opts.actionWindowH) ? opts.actionWindowH : 2,
      afterWindowH: Number.isFinite(opts.afterWindowH) ? opts.afterWindowH : 3,
    });

    // Empty-data honest path: no reconstructable triplets at all.
    if (!triplets.length) {
      const empty = document.createElement("div");
      empty.textContent = "Not enough data yet — keep logging your state and what you do next, and patterns will appear here.";
      empty.style.cssText = "opacity: 0.75; font-style: italic; margin: 4px 0;";
      root.appendChild(empty);
      this._appendWhatHelpedCaveat(root);
      container.appendChild(root);
      return;
    }

    // Group by (intent, action.type). Keep per-group deltas for outcome stats.
    // Composite key uses a printable Unit-Separator sentinel (␟, U+241F) so the
    // source stays plain text — never a raw NUL — and never collides with an
    // intent or action-type value.
    const KEY_SEP = "␟";
    const groups = new Map(); // key `intent␟type` → { intent, type, label, deltas:[] }
    for (const t of triplets) {
      const key = `${t.intent}${KEY_SEP}${t.action.type}`;
      if (!groups.has(key)) {
        groups.set(key, { intent: t.intent, type: t.action.type, label: t.action.label, deltas: [] });
      }
      groups.get(key).deltas.push(t.deltaState);
    }

    // Organise groups by intent for sectioned rendering. Each intent that has
    // ANY observations gets a sub-header; within it, qualifying groups
    // (n ≥ MIN_OBS) render as ranked "helped" lines, thin groups as honest
    // "not enough data" lines.
    const byIntent = new Map(); // intent → [group, …]
    for (const g of groups.values()) {
      if (!byIntent.has(g.intent)) byIntent.set(g.intent, []);
      byIntent.get(g.intent).push(g);
    }

    // Stable, human-friendly intent order: calming first (measurable), then
    // activating (descriptive), then anything else.
    const intentOrder = (intent) => {
      if (CALMING.has(intent)) return 0;
      if (ACTIVATING.has(intent)) return 1;
      return 2;
    };
    const sortedIntents = [...byIntent.keys()].sort((a, b) => {
      const d = intentOrder(a) - intentOrder(b);
      return d !== 0 ? d : a.localeCompare(b);
    });

    let renderedAnySuggestion = false;
    for (const intent of sortedIntents) {
      const intentGroups = byIntent.get(intent);
      const isCalming = CALMING.has(intent);

      const section = document.createElement("div");
      section.style.cssText = "margin: 10px 0 4px 0;";
      const head = document.createElement("div");
      head.style.cssText = "font-weight: 600; margin-bottom: 2px;";
      head.textContent = `Wanting to ${intent}`;
      section.appendChild(head);

      if (isCalming) {
        renderedAnySuggestion = this._renderCalmingIntent(section, intentGroups, MIN_OBS) || renderedAnySuggestion;
      } else if (ACTIVATING.has(intent)) {
        this._renderActivatingIntent(section, intentGroups, MIN_OBS);
      } else {
        // Unknown / future intent — show descriptively, never invent an outcome.
        this._renderActivatingIntent(section, intentGroups, MIN_OBS);
      }
      root.appendChild(section);
    }

    if (!renderedAnySuggestion) {
      const note = document.createElement("div");
      note.style.cssText = "opacity: 0.7; font-style: italic; margin: 8px 0 2px 0;";
      note.textContent = "No pattern has enough observations yet to surface as a suggestion — keep logging.";
      root.appendChild(note);
    }

    this._appendWhatHelpedCaveat(root);
    container.appendChild(root);
  }

  // Render a CALMING intent's groups. Outcome IS measurable on the
  // dysregulation ladder: success = share of triplets where deltaState < 0
  // (dysregulation dropped). Groups with n ≥ minObs render as ranked "helped"
  // lines (best outcome first); thinner groups render the honest "not enough
  // data yet" line. Returns true if at least one suggestion line was rendered.
  _renderCalmingIntent(section, groups, minObs) {
    // Compute outcome stats per group.
    const stats = groups.map((g) => {
      const n = g.deltas.length;
      const dropped = g.deltas.filter((d) => d < 0).length;
      const pct = n > 0 ? Math.round((dropped / n) * 100) : 0;
      const meanDelta = n > 0 ? g.deltas.reduce((a, b) => a + b, 0) / n : 0;
      return { label: g.label, type: g.type, n, pct, meanDelta };
    });

    const qualifying = stats.filter((s) => s.n >= minObs);
    const thin = stats.filter((s) => s.n < minObs);

    // Rank qualifying groups by OBSERVED OUTCOME (drop-share, then mean delta),
    // NOT by how often the action was used — this is the no-consumption-bias rule.
    qualifying.sort((a, b) => (b.pct - a.pct) || (a.meanDelta - b.meanDelta));

    let rendered = false;
    for (const s of qualifying) {
      const dir = s.meanDelta < 0 ? "dropped" : (s.meanDelta > 0 ? "rose" : "held");
      const avg = `${s.meanDelta > 0 ? "+" : ""}${s.meanDelta.toFixed(1)}`;
      const line = document.createElement("div");
      line.style.cssText = "margin: 2px 0; padding-left: 8px;";
      line.textContent =
        `→ ${s.label} helped ${s.pct}% of the time (n=${s.n}, avg state change ${avg}, ${dir}).`;
      section.appendChild(line);
      rendered = true;
    }

    for (const s of thin) {
      const line = document.createElement("div");
      line.style.cssText = "margin: 2px 0; padding-left: 8px; opacity: 0.7; font-style: italic;";
      line.textContent = `→ ${s.label}: not enough data yet (n=${s.n}) — keep logging.`;
      section.appendChild(line);
    }
    return rendered;
  }

  // Render an ACTIVATING (or unknown) intent's groups DESCRIPTIVELY. The
  // dysregulation ladder does NOT measure activation success, so we NEVER show
  // an outcome %. We report only what was logged + n, with an explicit caveat.
  // The MIN_OBS gate still governs the phrasing: a thin group says so honestly.
  _renderActivatingIntent(section, groups, minObs) {
    const caveat = document.createElement("div");
    caveat.style.cssText = "margin: 2px 0 2px 8px; font-size: 0.85em; opacity: 0.7; font-style: italic;";
    caveat.textContent = "(outcome not captured by the state scale yet — shown descriptively)";
    section.appendChild(caveat);

    // Order descriptively by observation count (most-observed first) — this is
    // not a recommendation ranking, just a stable display order; no outcome is implied.
    const sorted = groups
      .map((g) => ({ label: g.label, n: g.deltas.length }))
      .sort((a, b) => b.n - a.n);

    for (const s of sorted) {
      const line = document.createElement("div");
      if (s.n >= minObs) {
        line.style.cssText = "margin: 2px 0; padding-left: 8px;";
        line.textContent = `→ ${s.label}: logged ${s.n} times after this intent.`;
      } else {
        line.style.cssText = "margin: 2px 0; padding-left: 8px; opacity: 0.7; font-style: italic;";
        line.textContent = `→ ${s.label}: not enough data yet (n=${s.n}) — keep logging.`;
      }
      section.appendChild(line);
    }
  }

  // The mandatory one-line honesty caveat shown at the foot of the panel.
  _appendWhatHelpedCaveat(root) {
    const caveat = document.createElement("div");
    caveat.style.cssText = "margin: 10px 0 2px 0; font-size: 0.85em; opacity: 0.65; font-style: italic; border-top: 1px solid var(--background-modifier-border); padding-top: 6px;";
    caveat.textContent = "Reflects only what you've logged — not advice.";
    root.appendChild(caveat);
  }
}
