// @ts-check

/**
 * MockDataviewAdapter — returns predetermined page data for testing.
 */
export class MockDataviewAdapter {
  /**
   * @param {Object} [opts]
   * @param {Array<Object>} [opts.pages] — pages to return from pages()
   * @param {Object} [opts.current] — value to return from current()
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object<string, Array<Object>>} */
    this._pageResults = {};
    if (opts.pages) this._pageResults["*"] = opts.pages;
    this._currentResult = opts.current || null;
    /** @type {Array<{method: string, args: Array}>} */
    this._calls = [];
    this._paragraphs = [];
    this._fileLinks = {};
  }

  /** Reset recorded calls. */
  _reset() {
    this._calls = [];
    this._paragraphs = [];
  }

  /** @returns {Array<{method: string, args: Array}>} */
  get calls() { return this._calls; }

  /** @returns {string[]} — paragraphs rendered via dv.paragraph() */
  get paragraphs() { return this._paragraphs; }

  /** Set the result for a specific query string. */
  _setPageResult(query, pages) {
    this._pageResults[query] = pages;
  }

  pages(query) {
    this._calls.push({ method: "pages", args: [query] });
    if (this._pageResults[query] !== undefined) return this._pageResults[query];
    if (this._pageResults["*"] !== undefined) return this._pageResults["*"];
    return [];
  }

  current() {
    this._calls.push({ method: "current" });
    return this._currentResult;
  }

  fileLink(path, embed) {
    this._calls.push({ method: "fileLink", args: [path, embed] });
    if (this._fileLinks[path] !== undefined) return this._fileLinks[path];
    return embed ? `![[${path}]]` : `[[${path}]]`;
  }

  paragraph(text) {
    this._calls.push({ method: "paragraph" });
    this._paragraphs.push(text);
  }
}
