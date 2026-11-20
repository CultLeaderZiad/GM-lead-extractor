/*
 * Cluster businesses that are the same place or the same brand branch.
 * Rules and thresholds come from config/dedupe.json.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.LeadDedupe = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function cfg() {
    return LeadConfig.get().dedupe;
  }

  function socialHosts() {
    const socials = LeadConfig.get().socials || {};
    const hosts = [];
    Object.keys(socials.hosts || {}).forEach(function (key) {
      (socials.hosts[key] || []).forEach(function (host) { hosts.push(host); });
    });
    (socials.link_in_bio || []).forEach(function (host) { hosts.push(host); });
    return hosts;
  }

  function toAscii(value) {
    if (typeof LeadPhone !== "undefined" && LeadPhone.toAsciiDigits) return LeadPhone.toAsciiDigits(value);
    return String(value || "");
  }

  function parsePlaceRef(url) {
    const text = String(url || "");
    const place = text.match(/!19s(ChIJ[0-9A-Za-z_-]+)/);
    const feature = text.match(/!1s(0x[0-9a-f]+):(0x[0-9a-f]+)/i);
    let cid = "";
    if (feature) {
      try { cid = BigInt(feature[2]).toString(10); } catch (err) { cid = ""; }
    }
    const coords = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) || text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    return {
      placeId: place ? place[1] : "",
      cid: cid,
      lat: coords ? Number(coords[1]) : null,
      lng: coords ? Number(coords[2]) : null
    };
  }

  function phoneKey(lead) {
    const min = cfg().min_phone_digits || 8;
    const e164 = String(lead.phone_e164 || "").replace(/\D/g, "");
    if (e164.length >= min) return e164;
    const raw = toAscii(lead.phone_raw || lead.phone || "").replace(/\D/g, "");
    if (raw.length >= min && raw !== e164) return raw;
    return "";
  }

  function hostOf(value) {
    try {
      return new URL(value).hostname.replace(/^www\./, "").replace(/^m\./, "").toLowerCase();
    } catch (err) {
      return "";
    }
  }

  function registrableDomain(value) {
    const host = hostOf(value);
    if (!host || host.indexOf(".") === -1) return "";
    if (socialHosts().some(function (item) { return host === item || host.endsWith("." + item); })) return "";
    const suffixes = cfg().multi_suffixes || [];
    for (let i = 0; i < suffixes.length; i++) {
      if (host.endsWith("." + suffixes[i]) || host === suffixes[i]) {
        const parts = host.split(".");
        const suffixParts = suffixes[i].split(".").length;
        return parts.slice(-(suffixParts + 1)).join(".");
      }
    }
    const parts = host.split(".");
    return parts.slice(-2).join(".");
  }

  function normalizeTokens(name) {
    let text = toAscii(String(name || "")).toLowerCase();
    if (text.normalize) text = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    text = text.replace(/\u0640/g, "");
    text = text.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
    text = text.replace(/[^\p{L}\p{N}\s]/gu, " ");
    const stop = new Set(cfg().stopwords || []);
    const tokens = text.split(/\s+/).filter(function (token) { return token && !stop.has(token); });
    const extra = [];
    const table = cfg().transliteration || [];
    tokens.forEach(function (token) {
      table.forEach(function (pair) {
        const left = String(pair[0] || "").toLowerCase();
        const right = String(pair[1] || "");
        if (token === left) extra.push(right);
        if (token === right) extra.push(left);
      });
    });
    return tokens.concat(extra).sort();
  }

  function jaccard(left, right) {
    if (!left.length || !right.length) return 0;
    const a = new Set(left);
    const b = new Set(right);
    let inter = 0;
    a.forEach(function (token) { if (b.has(token)) inter += 1; });
    const union = a.size + b.size - inter;
    return union ? inter / union : 0;
  }

  function distanceMeters(a, b) {
    if (a == null || b == null || a.lat == null || b.lat == null || a.lng == null || b.lng == null) return null;
    const radius = 6371000;
    const p1 = a.lat * Math.PI / 180;
    const p2 = b.lat * Math.PI / 180;
    const dp = (b.lat - a.lat) * Math.PI / 180;
    const dl = (b.lng - a.lng) * Math.PI / 180;
    const h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function coordsOf(lead) {
    if (lead.lat != null && lead.lng != null) return { lat: Number(lead.lat), lng: Number(lead.lng) };
    return parsePlaceRef(lead.profile || "");
  }

  function empty(value) {
    return value == null || value === "" || value === "-" || value === "--";
  }

  function sourceRank(lead) {
    let rank = 1;
    if (lead.website_checked || lead.content_checked) rank = 2;
    if (lead.place_checked) rank = 3;
    return rank;
  }

  function unionList(target, extra, key) {
    const left = Array.isArray(target[key]) ? target[key] : [];
    const right = Array.isArray(extra[key]) ? extra[key] : [];
    const seen = new Set(left.map(function (item) { return JSON.stringify(item); }));
    right.forEach(function (item) {
      const mark = JSON.stringify(item);
      if (!seen.has(mark)) {
        seen.add(mark);
        left.push(item);
      }
    });
    target[key] = left;
  }

  function mergePair(base, extra) {
    const fields = ["name", "profile", "phone", "phone_raw", "phone_e164", "phone_type", "phone_country", "phone_country_code", "website", "category", "rating", "review_count", "hours", "address", "email", "email_guess", "email_guess_status", "email_guess_name", "email_guess_title", "country", "country_source", "country_hint", "query", "primary_gap", "gap_evidence", "gap_page_url", "offer_hint", "plus_code"];
    fields.forEach(function (field) {
      if (empty(base[field]) && !empty(extra[field])) base[field] = extra[field];
    });
    if (extra.place_checked) base.place_checked = true;
    if (extra.website_checked) base.website_checked = true;
    if (extra.content_checked) base.content_checked = true;
    if (extra.hours_checked) base.hours_checked = true;
    if (extra.booking_checked) base.booking_checked = true;
    if (extra.reviews_checked) base.reviews_checked = true;
    if (base.has_booking !== true && extra.has_booking === true) base.has_booking = true;
    if (base.owner_replies !== true && extra.owner_replies === true) base.owner_replies = true;
    if (base.unclaimed !== true && extra.unclaimed === true) base.unclaimed = true;
    ["role_emails", "person_emails", "seen_in_queries", "sources"].forEach(function (key) {
      unionList(base, extra, key);
    });
    const socials = Object.assign({ linkedin: "", instagram: "", facebook: "", whatsapp: "", tiktok: "", snapchat: "", x: "", youtube: "" }, base.socials || {});
    Object.keys(socials).forEach(function (key) {
      if ((!socials[key] || socials[key] === "") && extra.socials && extra.socials[key]) socials[key] = extra.socials[key];
    });
    base.socials = socials;
    if (extra.first_seen && (!base.first_seen || extra.first_seen < base.first_seen)) base.first_seen = extra.first_seen;
    if (extra.last_seen && (!base.last_seen || extra.last_seen > base.last_seen)) base.last_seen = extra.last_seen;
    return base;
  }

  function branchOf(lead) {
    const ref = coordsOf(lead);
    return {
      name: lead.name || "",
      address: lead.address || "",
      profile: lead.profile || "",
      lat: ref.lat == null ? null : ref.lat,
      lng: ref.lng == null ? null : ref.lng,
      rating: lead.rating || ""
    };
  }

  function cluster(leads, options) {
    const settings = options || cfg();
    const items = (leads || []).map(function (lead) { return Object.assign({}, lead); });
    const parent = items.map(function (_, index) { return index; });
    function find(index) {
      while (parent[index] !== index) {
        parent[index] = parent[parent[index]];
        index = parent[index];
      }
      return index;
    }
    function union(a, b) {
      const left = find(a);
      const right = find(b);
      if (left !== right) parent[right] = left;
    }
    const brand = {};
    function tagBrand(key, index) {
      if (!key) return;
      if (!brand[key]) brand[key] = [];
      brand[key].push(index);
    }
    function closeEnough(a, b, limit) {
      const meters = distanceMeters(coordsOf(a), coordsOf(b));
      if (meters == null) return true;
      return meters <= limit;
    }
    const buckets = new Map();
    function addKey(key, index) {
      if (!key) return;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(index);
    }
    items.forEach(function (lead, index) {
      const ref = parsePlaceRef(lead.profile || "");
      if (lead.lat == null && ref.lat != null) {
        lead.lat = ref.lat;
        lead.lng = ref.lng;
      }
      if (ref.placeId) addKey("p:" + ref.placeId, index);
      if (ref.cid) addKey("c:" + ref.cid, index);
      const tel = phoneKey(lead);
      const domain = registrableDomain(lead.website || "");
      if (tel) tagBrand("tel:" + tel, index);
      if (domain) tagBrand("d:" + domain, index);
      if (tel) addKey("tel:" + tel, index);
      if (domain) addKey("d:" + domain, index);
    });
    buckets.forEach(function (list, key) {
      if (key.indexOf("p:") === 0 || key.indexOf("c:") === 0) {
        for (let i = 1; i < list.length; i++) union(list[0], list[i]);
        return;
      }
      for (let i = 1; i < list.length; i++) {
        if (settings.collapse_branches !== false || closeEnough(items[list[0]], items[list[i]], settings.branch_distance_m)) {
          union(list[0], list[i]);
        }
      }
    });
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (find(i) === find(j)) continue;
        const score = jaccard(normalizeTokens(items[i].name), normalizeTokens(items[j].name));
        if (score < settings.name_jaccard) continue;
        const meters = distanceMeters(coordsOf(items[i]), coordsOf(items[j]));
        if (meters == null) continue;
        if (meters <= settings.name_distance_m) union(i, j);
      }
    }
    const groups = new Map();
    items.forEach(function (lead, index) {
      const rootId = find(index);
      if (!groups.has(rootId)) groups.set(rootId, []);
      groups.get(rootId).push(lead);
    });
    const brandIds = {};
    let brandSeq = 1;
    Object.keys(brand).forEach(function (key) {
      const id = "brand-" + brandSeq;
      brandSeq += 1;
      brand[key].forEach(function (index) { brandIds[index] = id; });
    });
    const merged = [];
    groups.forEach(function (group) {
      const ordered = group.slice().sort(function (a, b) { return sourceRank(b) - sourceRank(a); });
      const base = Object.assign({ socials: {}, role_emails: [], person_emails: [], seen_in_queries: [], sources: [] }, ordered[0]);
      for (let i = 1; i < ordered.length; i++) mergePair(base, ordered[i]);
      base.merged_from = ordered.map(function (lead) { return lead.profile; }).filter(Boolean);
      base.branches = ordered.length > 1 ? ordered.slice(1).map(branchOf) : [];
      if (!base.brand_group_id) {
        const tel = phoneKey(base);
        const domain = registrableDomain(base.website || "");
        base.brand_group_id = (tel && brandIds[items.indexOf(ordered[0])]) || (domain ? "domain:" + domain : "");
      }
      if (!base.first_seen) base.first_seen = new Date().toISOString();
      base.last_seen = new Date().toISOString();
      merged.push(base);
    });
    return merged;
  }

  function audit(leads) {
    const seen = { place: {}, phone: {}, domain: {} };
    const dupes = [];
    (leads || []).forEach(function (lead, index) {
      const ref = parsePlaceRef(lead.profile || "");
      [["place", ref.placeId || ref.cid], ["phone", phoneKey(lead)], ["domain", registrableDomain(lead.website || "")]].forEach(function (pair) {
        if (!pair[1]) return;
        if (seen[pair[0]][pair[1]] != null) dupes.push({ kind: pair[0], key: pair[1], rows: [seen[pair[0]][pair[1]], index] });
        else seen[pair[0]][pair[1]] = index;
      });
    });
    return dupes;
  }

  return {
    parsePlaceRef: parsePlaceRef,
    phoneKey: phoneKey,
    registrableDomain: registrableDomain,
    normalizeTokens: normalizeTokens,
    jaccard: jaccard,
    distanceMeters: distanceMeters,
    cluster: cluster,
    audit: audit
  };
});
