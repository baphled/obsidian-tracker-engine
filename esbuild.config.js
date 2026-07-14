import * as esbuild from 'esbuild'
import sveltePlugin from 'esbuild-svelte'
import svelteConfig from './svelte.config.js'

const flags = process.argv.slice(2)
const pluginOnly = flags.includes('--plugin-only')
const buildAll = flags.includes('--all')

const libraryShared = {
  entryPoints: ['src/index.js'],
  bundle: true,
  sourcemap: true,
}

// The plugin build is the ONLY build that compiles Svelte components.
// The library builds (ESM/CJS/IIFE) stay dependency-free and never touch
// the capture modal's .svelte files, so they keep using plain esbuild.
const pluginConfig = {
  entryPoints: ['src/plugin/main.js'],
  bundle: true,
  sourcemap: true,
  format: 'cjs',
  outfile: 'dist/main.js',
  external: ['obsidian'],
  define: { 'app': 'globalThis.app' },
  // esbuild-svelte compiles .svelte imports in the plugin source tree.
  plugins: [sveltePlugin(svelteConfig)],
  // Unwrap the default export — Obsidian's plugin loader expects
  // module.exports to be the Plugin class directly, not an object
  // with a `default` key.
  footer: { js: '\nmodule.exports = module.exports.default || module.exports;' },
}

const libraryBuilds = [
  esbuild.build({ ...libraryShared, format: 'esm', outfile: 'dist/tracker-engine.mjs' }),
  esbuild.build({ ...libraryShared, format: 'cjs', outfile: 'dist/tracker-engine.cjs' }),
  esbuild.build({
    ...libraryShared,
    format: 'iife',
    globalName: 'TrackerEngine',
    outfile: 'dist/tracker-engine.iife.js',
    footer: { js: 'if (typeof window !== "undefined") { window.TrackerEngine = TrackerEngine; }' },
  }),
]

if (pluginOnly) {
  await esbuild.build(pluginConfig)
} else if (buildAll) {
  await Promise.all([...libraryBuilds, esbuild.build(pluginConfig)])
} else {
  await Promise.all(libraryBuilds)
}
