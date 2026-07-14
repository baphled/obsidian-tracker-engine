import { defineConfig } from 'vitest/config'
import { compile } from 'svelte/compiler'
import { readFileSync } from 'node:fs'

/**
 * Minimal inline Svelte 4 transform for vitest.
 *
 * The project pins Svelte 4, but `@sveltejs/vite-plugin-svelte` latest only
 * peers with Svelte 5, and its v3/v4 line peers with Vite 5 (this project
 * runs Vite 7 via Vitest 3). Rather than force incompatible peer deps, we
 * compile `.svelte` files directly with the already-installed `svelte`
 * package's compiler. This mirrors what esbuild-svelte does for the plugin
 * build and keeps the test runner dependency-free.
 *
 * @returns {import('vite').Plugin}
 */
function inlineSvelte() {
  return {
    name: 'tracker-engine-inline-svelte',
    enforce: 'pre',
    transform(_src, id) {
      if (!id.endsWith('.svelte')) return null
      const file = id.replace(/\?.*$/, '')
      const source = readFileSync(file, 'utf-8')
      const result = compile(source, {
        generate: 'dom',
        css: 'injected',
        filename: file,
      })
      return { code: result.js.code, map: result.js.map }
    },
  }
}

export default defineConfig({
  resolve: {
    alias: {
      // obsidian is an external dependency resolved at runtime by Obsidian.
      // Provide a mock for the test environment.
      obsidian: new URL('./test/__mocks__/obsidian.js', import.meta.url).pathname,
    },
  },
  plugins: [inlineSvelte()],
  test: {
    environment: 'jsdom',
    coverage: {
      reporter: ['text', 'json', 'html', 'lcov'],
      provider: 'v8',
      include: ['src/**'],
      reportOnFailure: true,
    },
  },
})
