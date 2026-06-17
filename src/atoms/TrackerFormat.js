// @ts-check
/**
 * TrackerFormat — shared display formatters for per-event tracker views.
 *
 * Reuses the Decorator (display-formatting) layer generically: the per-event
 * views used to each copy-paste these helpers. They now live here once and are
 * invoked directly from the package.
 *
 * Invoke via:
 *   import { TrackerFormat } from './TrackerFormat.js';
 *   const f = new TrackerFormat();
 *   f.fmtText(p.field); f.fmtNum(p.amount); f.fmtBool(p.with_food);
 *
 * British English throughout.
 *
 * @module
 */
class TrackerFormat {
  isAnswered(v) {
    if (v === null || v === undefined) return false;
    if (typeof v === "string" && v.trim() === "") return false;
    return true;
  }
  fmtText(v) { return this.isAnswered(v) ? String(v) : "—"; }
  fmtNum(v) { return (typeof v === "number" && !Number.isNaN(v)) ? String(v) : "—"; }
  fmtBool(v) { return v === true ? "yes" : (v === false ? "no" : "—"); }

  // ---------- Link / File-field rendering (shared) ----------
  //
  // File/Link-typed FileClass fields store a wikilink. Dataview surfaces
  // that value as one of: a Link object, a "[[Note Name]]" string, a bare
  // path/name string, or blank. The helpers below normalise all four shapes.

  // Has the value got a navigable target?
  isLinkValue(v) {
    if (v === null || v === undefined) return false;
    if (typeof v === "object") return !!(v.path || v.subpath || v.display);
    return String(v).trim() !== "";
  }

  // Normalise a File/Link value to the note's display name (basename, no `.md`,
  // no `[[ ]]`, alias-aware). Returns "" when blank.
  linkTarget(v) {
    if (v === null || v === undefined) return "";
    if (typeof v === "object") {
      const raw = v.display || v.path || "";
      return String(raw).split("/").pop().replace(/\.md$/, "");
    }
    const s = String(v).trim();
    if (s === "") return "";
    return s.replace(/^\[\[|\]\]$/g, "").split("|")[0].split("/").pop().replace(/\.md$/, "");
  }

  // Build a clickable Obsidian internal-link anchor for a File/Link value.
  linkEl(v, sourcePath) {
    const target = this.linkTarget(v);
    if (!target) return null;
    const a = document.createElement("a");
    a.classList.add("internal-link");
    a.textContent = target;
    a.dataset.href = target;
    a.setAttribute("href", target);
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener");
    if (sourcePath) a.dataset.sourcePath = String(sourcePath);
    return a;
  }

  // Dataview Link for a File/Link value, for use INSIDE dv.table cells.
  fileLinkFor(dv, v) {
    if (!this.isLinkValue(v)) return "—";
    if (v && typeof v === "object" && v.path) return v;
    const target = this.linkTarget(v);
    if (!target) return "—";
    return dv.fileLink(target);
  }
}

export { TrackerFormat };

/**
 * Render an empty state message into a DOM container.
 * Extracted from TrackerWidgets.renderEmptyState().
 * @param {HTMLElement} container — DOM element
 * @param {string} [message] — custom message (default: "_No data yet._")
 */
export function renderEmptyState(container, message) {
  const p = document.createElement("p");
  p.textContent = message || "_No data yet._";
  p.style.cssText = "opacity: 0.7; font-style: italic; margin: 8px 0;";
  container.appendChild(p);
}
