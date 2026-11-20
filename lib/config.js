/*
 * Shipped defaults live in config/*.json. The extension loads config/defaults.js.
 * User edits are an overlay from Settings, never a second copy of the rules.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.LeadConfig = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function readJsonFiles() {
    const fs = require("fs");
    const path = require("path");
    const dir = path.join(__dirname, "..", "config");
    function load(name) {
      return JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
    }
    return {
      phonePlans: load("phone-plans.json"),
      geo: load("geo.json"),
      scoring: load("scoring.json"),
      dedupe: load("dedupe.json"),
      emailRules: load("email-rules.json"),
      crawl: load("crawl.json"),
      socials: load("socials.json"),
      exportMap: load("export.json"),
      niches: JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "niches.json"), "utf8"))
    };
  }

  function defaults() {
    if (typeof LEAD_DEFAULTS !== "undefined") return LEAD_DEFAULTS;
    return readJsonFiles();
  }

  function deepMerge(base, extra) {
    if (Array.isArray(base)) return Array.isArray(extra) ? extra.slice() : base.slice();
    if (!base || typeof base !== "object") return extra === undefined ? base : extra;
    const out = {};
    Object.keys(base).forEach(function (key) { out[key] = base[key]; });
    if (!extra || typeof extra !== "object" || Array.isArray(extra)) return extra === undefined ? out : extra;
    Object.keys(extra).forEach(function (key) {
      if (extra[key] && typeof extra[key] === "object" && !Array.isArray(extra[key]) && base[key] && typeof base[key] === "object" && !Array.isArray(base[key])) {
        out[key] = deepMerge(base[key], extra[key]);
      } else {
        out[key] = extra[key];
      }
    });
    return out;
  }

  let overlay = {};

  function get() {
    return deepMerge(defaults(), overlay);
  }

  function setOverlay(value) {
    overlay = value || {};
  }

  return {
    get: get,
    setOverlay: setOverlay,
    defaults: defaults,
    deepMerge: deepMerge
  };
});
