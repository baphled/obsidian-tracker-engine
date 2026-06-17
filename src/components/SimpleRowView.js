// @ts-check
/**
 * SimpleRowView — single-function entry point for per-event log views.
 *
 * Wraps TrackerView to match the old `customJS.TrackerRows.renderCaptured(dv,
 * fileClass, opts)` API, so individual view.js files can migrate from customJS
 * to the engine with minimal changes.
 *
 * Usage:
 *   import { SimpleRowView, FileClassReader, TrackerModals, TrackerFiles,
 *            TrackerSchema, TrackerFieldRenderer, CapturedTableComponent } from 'obsidian-tracker-engine';
 *
 *   const view = new SimpleRowView({
 *     fileClassReader: new FileClassReader(fsAdapter),
 *     fieldRenderer: new TrackerFieldRenderer(modals),
 *     modals: new TrackerModals(obsAdapter),
 *     schema: TrackerSchema,
 *     capturedTable: new CapturedTableComponent({ fsAdapter, obsAdapter })
 *   });
 *   view.render(dv, "🚬 Nicotine Log");
 *   view.render(dv, "🍞 Food Log", { overrides: { recipe: myOverride } });
 *
 * British English throughout.
 *
 * @module
 */

import { TrackerView } from './TrackerView.js';
import { CapturedTableComponent } from './CapturedTableComponent.js';
import { TrackerFieldRenderer } from './TrackerFieldRenderer.js';

export class SimpleRowView {
  /**
   * @param {Object} deps
   * @param {Object} deps.fileClassReader — FileClassReader instance
   * @param {Object} [deps.fieldRenderer] — TrackerFieldRenderer instance (auto-created if omitted)
   * @param {Object} deps.modals — TrackerModals instance
   * @param {Object} deps.schema — TrackerSchema (static methods like requiredFor, isAnswered)
   * @param {Object} [deps.capturedTable] — CapturedTableComponent instance (auto-created if omitted)
   * @param {Object} deps.fsAdapter — FileSystemAdapter (for auto-creating capturedTable)
   * @param {Object} deps.obsAdapter — ObsidianAdapter (for auto-creating capturedTable)
   */
  constructor(deps) {
    deps = deps || {};
    const capturedTable = deps.capturedTable || new CapturedTableComponent({
      fsAdapter: deps.fsAdapter,
      obsAdapter: deps.obsAdapter,
    });
    const fieldRenderer = deps.fieldRenderer || new TrackerFieldRenderer(deps.modals);

    this._view = new TrackerView({
      fileClassReader: deps.fileClassReader,
      fieldRenderer,
      modals: deps.modals,
      schema: deps.schema,
      capturedTable,
    });
  }

  /**
   * Render a single-entry captured table.
   *
   * @param {Object} dv — Dataview API (must have dv.current() and dv.container)
   * @param {string} fileClass — FileClass display name (e.g. "🚬 Nicotine Log")
   * @param {Object} [opts] — optional overrides
   * @param {Object} [opts.overrides] — { fieldName: (page, modals, fileClass, defaultRow) => row }
   * @param {string[]} [opts.hide] — field names to skip
   * @param {Array} [opts.sections] — [{ section: "Title", fields: ["a","b"] }]
   * @param {Function[]} [opts.customSections] — [(page, modals) => row[]]
   */
  render(dv, fileClass, opts) {
    opts = opts || {};
    const page = dv && dv.current ? dv.current() : null;
    if (!page || !page.file) {
      if (dv && typeof dv.paragraph === 'function') {
        dv.paragraph('_⚠ Note not yet indexed — please wait a moment and reload._');
      }
      return;
    }

    const container = dv && dv.container ? dv.container : null;
    if (!container) return;

    this._view.render(container, {
      fileClass,
      page,
      filePath: String(page.file.path),
      hide: opts.hide,
      overrides: opts.overrides,
      sections: opts.sections,
      customSections: opts.customSections,
    });
  }
}
