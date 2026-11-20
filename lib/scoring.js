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

  const WEIGHTS = {
    noWebsite: 26,
    notHttps: 10,
    unreachable: 16,
    slow: 8,
    lowRating: 12,
    fewReviews: 8,
    ownerSilent: 12,
    noBooking: 8,
    noHours: 8,
    noSocial: 12,
    noContactChannel: 14
  };

  const FEW_REVIEWS_BELOW = 10;
  const LOW_RATING_BELOW = 4;
  const SLOW_MS = 4000;
  const SCORE_CAP = 100;

  const LABELS = {
    noWebsite: "No website",
    notHttps: "Website not HTTPS",
    unreachable: "Website unreachable",
    slow: "Website slow to respond",
    lowRating: "Rating below 4.0",
    fewReviews: "Few reviews",
    ownerSilent: "Owner not replying to reviews",
    noBooking: "No online booking link",
    noHours: "No hours listed",
    noSocial: "No social links",
    noContactChannel: "No contact form or WhatsApp link"
  };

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

  function computeAssessment(lead) {
    const source = lead || {};
    const keys = [];
    function add(key) {
      if (keys.indexOf(key) === -1) keys.push(key);
    }

    const owned = hasOwnedWebsite(source);
    if (!owned) {
      add("noWebsite");
      if (!hasAnySocial(source)) add("noSocial");
      if (!hasWhatsApp(source)) add("noContactChannel");
    } else {
      const url = referenceUrl(source);
      if (/^http:\/\//i.test(url)) add("notHttps");
      if (source.website_checked && source.site_status === "unreachable") add("unreachable");
      else if (source.website_checked && source.site_status === "slow") add("slow");
      if (source.content_checked && !hasAnySocial(source)) add("noSocial");
      if (source.content_checked && !source.has_contact_form && !hasWhatsApp(source)) add("noContactChannel");
    }

    const rating = parseRating(source.rating);
    if (rating != null && rating < LOW_RATING_BELOW) add("lowRating");

    const reviews = parseCount(source.review_count);
    if (reviews != null && reviews < FEW_REVIEWS_BELOW) add("fewReviews");

    if (source.reviews_checked && reviews != null && reviews > 0 && source.owner_replies === false) {
      add("ownerSilent");
    }

    const bookingKnown = !!(source.booking_checked || source.content_checked);
    const hasBooking = source.has_booking === true || source.website_has_booking === true;
    if (bookingKnown && !hasBooking) add("noBooking");

    if (source.hours_checked && !String(source.hours || "").trim()) add("noHours");

    let score = 0;
    keys.forEach(function (key) {
      score += WEIGHTS[key] || 0;
    });
    if (score > SCORE_CAP) score = SCORE_CAP;

    return {
      weakPoints: keys.map(function (key) { return LABELS[key]; }),
      weakPointsText: keys.map(function (key) { return LABELS[key]; }).join("; "),
      score: score,
      keys: keys
    };
  }

  return {
    WEIGHTS: WEIGHTS,
    LABELS: LABELS,
    FEW_REVIEWS_BELOW: FEW_REVIEWS_BELOW,
    LOW_RATING_BELOW: LOW_RATING_BELOW,
    SLOW_MS: SLOW_MS,
    SCORE_CAP: SCORE_CAP,
    parseRating: parseRating,
    parseCount: parseCount,
    computeAssessment: computeAssessment,
    hasOwnedWebsite: hasOwnedWebsite
  };
});
