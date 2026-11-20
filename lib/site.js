/*
 * Website URL helpers. Social hosts are not treated as an owned website.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.LeadSite = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const SOCIAL_HOSTS = [
    "facebook.com",
    "fb.com",
    "instagram.com",
    "linkedin.com",
    "twitter.com",
    "x.com",
    "tiktok.com",
    "snapchat.com",
    "youtube.com",
    "wa.me",
    "whatsapp.com",
    "api.whatsapp.com"
  ];

  function hostnameOf(value) {
    try {
      return new URL(value).hostname.replace(/^www\./, "").toLowerCase();
    } catch (err) {
      return "";
    }
  }

  function hostMatches(hostname, base) {
    return hostname === base || hostname.endsWith("." + base);
  }

  function isSocialHost(hostname) {
    const host = String(hostname || "").replace(/^www\./, "").toLowerCase();
    return SOCIAL_HOSTS.some(function (item) {
      return hostMatches(host, item);
    });
  }

  function isGoogleHost(hostname) {
    const host = String(hostname || "").replace(/^www\./, "").toLowerCase();
    return host === "google.com" || host.startsWith("google.") || host.endsWith(".google.com") || host === "gstatic.com" || host.endsWith(".gstatic.com") || host === "goo.gl" || host === "maps.app.goo.gl";
  }

  function unwrapMapsUrl(input) {
    const raw = String(input || "").trim();
    if (!raw) return "";
    try {
      const url = new URL(raw);
      const host = url.hostname.replace(/^www\./, "");
      if (host.startsWith("google.") && url.pathname.indexOf("/url") === 0) {
        return url.searchParams.get("q") || url.searchParams.get("url") || raw;
      }
    } catch (err) {
      return raw;
    }
    return raw;
  }

  function canonicalWebsite(input) {
    let href = unwrapMapsUrl(input);
    if (!href || href === "-" || href === "--") return "";
    if (href.startsWith("//")) href = "https:" + href;
    try {
      const url = new URL(href);
      if (url.protocol !== "http:" && url.protocol !== "https:") return "";
      if (isGoogleHost(url.hostname)) return "";
      url.hash = "";
      return url.href;
    } catch (err) {
      return "";
    }
  }

  function ownedWebsite(input) {
    const href = canonicalWebsite(input);
    if (!href) return "";
    if (isSocialHost(hostnameOf(href))) return "";
    return href;
  }

  function socialKindFromUrl(input) {
    const href = canonicalWebsite(input);
    if (!href) return "";
    const host = hostnameOf(href);
    const configured = typeof LeadConfig !== "undefined" && LeadConfig.get ? LeadConfig.get().socials.hosts : null;
    const table = configured || {
      linkedin: ["linkedin.com"],
      instagram: ["instagram.com"],
      facebook: ["facebook.com", "fb.com"],
      whatsapp: ["wa.me", "whatsapp.com"],
      tiktok: ["tiktok.com"],
      snapchat: ["snapchat.com"],
      x: ["x.com", "twitter.com"],
      youtube: ["youtube.com"]
    };
    const keys = Object.keys(table);
    for (let i = 0; i < keys.length; i++) {
      const hosts = table[keys[i]] || [];
      if (hosts.some(function (item) { return host === item || host.endsWith("." + item); })) return keys[i];
    }
    return "";
  }

  function domainOf(input) {
    const href = canonicalWebsite(input);
    if (!href) return "";
    const host = hostnameOf(href);
    if (!host || host.indexOf(".") === -1) return "";
    if (isSocialHost(host) || isGoogleHost(host)) return "";
    return host;
  }

  function sameSiteUrl(base, candidate) {
    try {
      const left = new URL(base);
      const right = new URL(candidate, left);
      if (right.protocol !== "http:" && right.protocol !== "https:") return "";
      const lh = left.hostname.replace(/^www\./, "").toLowerCase();
      const rh = right.hostname.replace(/^www\./, "").toLowerCase();
      if (lh !== rh) return "";
      if (/\.(png|jpe?g|gif|svg|webp|pdf|zip|mp4|mp3|css|js|ico|woff2?)($|\?)/i.test(right.pathname)) return "";
      right.hash = "";
      return right.href;
    } catch (err) {
      return "";
    }
  }

  return {
    hostnameOf: hostnameOf,
    isSocialHost: isSocialHost,
    unwrapMapsUrl: unwrapMapsUrl,
    canonicalWebsite: canonicalWebsite,
    ownedWebsite: ownedWebsite,
    socialKindFromUrl: socialKindFromUrl,
    domainOf: domainOf,
    sameSiteUrl: sameSiteUrl
  };
});
