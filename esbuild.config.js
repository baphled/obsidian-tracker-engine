import * as esbuild from 'esbuild'

const flags = process.argv.slice(2)
const pluginOnly = flags.includes('--plugin-only')
const buildAll = flags.includes('--all')

const libraryShared = {
  entryPoints: ['src/index.js'],
  bundle: true,
  sourcemap: true,
}

const pluginConfig = {
  entryPoints: ['src/plugin/main.js'],
  bundle: true,
  sourcemap: true,
  format: 'iife',
  outfile: 'dist/main.js',
  external: ['obsidian'],
  define: { 'app': 'globalThis.app' },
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
