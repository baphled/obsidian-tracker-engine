// @ts-check
/**
 * ConfigDefaults — default configuration values for the tracker engine.
 *
 * This is now an empty object. Users define their own trackers via
 * Settings → Tracker Configs or the "Create Tracker Type" command.
 * The plugin engine provides the framework; users supply the tracker definitions.
 *
 * @module
 */

/** @type {Object<string, {folder:string, label:string, icon:string, required:string[]}>} */
export const ConfigDefaults = {};

/**
 * The base vault path for all tracker folders.
 * Users can override via trackerBasePath setting.
 * @type {string}
 */
export const TRACKER_BASE_PATH = "Tracker";