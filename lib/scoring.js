/*
 * Plain-language weak points and an opportunity score.
 * Higher means the business has more gaps an automation agency can help with.
 * Points are only added for signals that were actually observed.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.LeadScoring = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function scoringConfig() {
    return LeadConfig.get().scoring;
  }

  function weightMap() {
    const map = {};
    scoringConfig().rules.forEach(function (rule) { map[rule.id] = rule.weight; });
    return map;
  }

  function labelMap() {
    const map = {};
    scoringConfig().rules.forEach(function (rule) { map[rule.id] = rule.label_en; });
    return map;
  }

  function toAsciiDigits(value) {
    if (typeof LeadPhone !== "undefined" && LeadPhone.toAsciiDigits) return LeadPhone.toAsciiDigits(value);
    return String(value ?? "");
  }

  function parseCount(value) {
    if (value == null || value === "") return null;
    if (typeof value === "number" && Number.isFinite(value)) return value;
    const ascii = toAsciiDigits(value);
    const match = ascii.match(/\d[\d,]*/);
    if (!match) return null;
    const number = parseInt(match[0].replace(/,/g, ""), 10);
    return Number.isFinite(number) ? number : null;
  }

  function parseRating(value) {
    if (value == null || value === "") return null;
    if (typeof value === "number" && Number.isFinite(value)) return value;
    const ascii = toAsciiDigits(value).trim().replace(",", ".");
    const match = ascii.match(/\d+(?:\.\d+)?/);
    if (!match) return null;
    const number = parseFloat(match[0]);
    if (!Number.isFinite(number) || number < 0 || number > 5) return null;
    return number;
  }

  function cleanWebsite(value) {
    const website = String(value || "").trim();
    if (!website || website === "-" || website === "--") return "";
    return website;
  }

  function hasOwnedWebsite(lead) {
    const website = cleanWebsite(lead && lead.website);
    if (!website) return false;
    if (!/^https?:\/\//i.test(website)) return false;
    if (typeof LeadSite !== "undefined" && LeadSite.ownedWebsite) {
      return !!LeadSite.ownedWebsite(website);
    }
    return true;
  }

  function referenceUrl(lead) {
    return cleanWebsite(lead.final_url) || cleanWebsite(lead.website);
  }

  function socialsOf(lead) {
    const socials = (lead && lead.socials) || {};
    return {
      linkedin: socials.linkedin || "",
      instagram: socials.instagram || "",
      facebook: socials.facebook || "",
      whatsapp: socials.whatsapp || ""
    };
  }

  function hasAnySocial(lead) {
    const socials = socialsOf(lead);
    return !!(socials.linkedin || socials.instagram || socials.facebook || socials.whatsapp);
  }

  function hasWhatsApp(lead) {
    return !!socialsOf(lead).whatsapp;
  }

  function ruleMatches(rule, source, owned) {
    const op = rule.when && rule.when.op;
    const rating = parseRating(source.rating);
    const reviews = parseCount(source.review_count);
    const socials = socialsOf(source);
    const anySocial = !!(socials.linkedin || socials.instagram || socials.facebook || socials.whatsapp || socials.tiktok || socials.snapchat || socials.x);
    const hasBooking = source.has_booking === true || source.website_has_booking === true;
    if (op === "no_owned_website") return !owned;
    if (op === "not_https") return owned && /^http:\/\//i.test(referenceUrl(source));
    if (op === "site_status") {
      if (!owned || !source.website_checked) return false;
      if (rule.when.value === "slow" && source.site_status === "unreachable") return false;
      return source.site_status === rule.when.value;
    }
    if (op === "rating_below") return rating != null && rating < scoringConfig().low_rating_below;
    if (op === "reviews_below") return reviews != null && reviews < scoringConfig().few_reviews_below;
    if (op === "below_top10") return typeof source.reviews_vs_top10_median === "number" && source.reviews_vs_top10_median < 0;
    if (op === "owner_silent") return !!(source.reviews_checked && reviews != null && reviews > 0 && source.owner_replies === false);
    if (op === "no_booking") return !!(source.booking_checked || source.content_checked) && !hasBooking;
    if (op === "no_hours") return !!(source.hours_checked && !String(source.hours || "").trim());
    if (op === "unclaimed") return source.unclaimed === true;
    if (op === "no_social") {
      if (anySocial) return false;
      if (!owned) return true;
      return !!source.content_checked;
    }
    if (op === "no_contact_channel") {
      if (socials.whatsapp || source.has_contact_form) return false;
      if (!owned) return true;
      return !!source.content_checked;
    }
    if (op === "switchboard_only") return source.phone_type === "toll_free" || source.phone_type === "unified";
    return false;
  }

  function computeAssessment(lead) {
    const source = lead || {};
    const keys = [];
    function add(key) {
      if (keys.indexOf(key) === -1) keys.push(key);
    }
    const owned = hasOwnedWebsite(source);
    scoringConfig().rules.forEach(function (rule) {
      if (ruleMatches(rule, source, owned)) add(rule.id);
    });
    let score = 0;
    const weights = weightMap();
    const labels = labelMap();
    keys.forEach(function (key) { score += weights[key] || 0; });
    const cap = scoringConfig().cap;
    if (score > cap) score = cap;
    const primary = keys.slice().sort(function (a, b) { return (weights[b] || 0) - (weights[a] || 0); })[0] || "";
    const primaryRule = scoringConfig().rules.filter(function (rule) { return rule.id === primary; })[0];
    return {
      weakPoints: keys.map(function (key) { return labels[key]; }),
      weakPointsText: keys.map(function (key) { return labels[key]; }).join("; "),
      score: score,
      keys: keys,
      primaryGap: primary ? labels[primary] : "",
      offerHint: primaryRule ? primaryRule.offer_hint || "" : ""
    };
  }

  return {
    get WEIGHTS() { return weightMap(); },
    get LABELS() { return labelMap(); },
    get FEW_REVIEWS_BELOW() { return scoringConfig().few_reviews_below; },
    get LOW_RATING_BELOW() { return scoringConfig().low_rating_below; },
    get SLOW_MS() { return scoringConfig().slow_ms; },
    get SCORE_CAP() { return scoringConfig().cap; },
    parseRating: parseRating,
    parseCount: parseCount,
    computeAssessment: computeAssessment,
    hasOwnedWebsite: hasOwnedWebsite
  };
});
