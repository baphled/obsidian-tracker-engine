// @ts-check
/**
 * Svelte configuration shared by esbuild-svelte (plugin build) and the
 * inline vitest transform.
 *
 * Kept intentionally minimal — esbuild-svelte does not require the
 * `svelte-preprocess` / `vitePreprocess` machinery. The entry-capture
 * components are plain Svelte 4 with no TypeScript or SCSS.
 *
 * British English throughout.
 *
 * @module
 */

export default {
  compilerOptions: {
    /**
     * Inline component CSS into the JS output so styles ship with the
     * plugin bundle without a separate stylesheet pipeline.
     */
    css: 'injected',
  },
};
