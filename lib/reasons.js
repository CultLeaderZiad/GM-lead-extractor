/*
 * Every empty output cell gets a reason. The words come from the lead's
 * checked flags, not from a guess.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.LeadReasons = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function owned(lead) {
    const website = String((lead && lead.website) || "").trim();
    return /^https?:\/\//i.test(website) && website !== "-" && website !== "--";
  }

  function explain(lead) {
    const row = lead || {};
    const reasons = {};
    if (!row.phone_e164) reasons.phone_e164 = row.phone_raw || (row.phone && row.phone !== "-") ? "unmatched_plan" : (row.place_checked ? "not_on_listing" : "not_checked");
    if (!row.phone_type) reasons.phone_type = row.phone_e164 ? "plan_has_no_type" : reasons.phone_e164;
    if (!row.country && !row.phone_country) reasons.country = "no_location";
    if (!owned(row)) reasons.website = row.place_checked ? "no_website" : "not_checked";
    if (!(row.role_emails && row.role_emails.length)) {
      reasons.role_emails = !owned(row) ? (reasons.website || "no_website") : (row.content_checked ? "none_found" : (row.site_status === "unreachable" ? "site_unreachable" : "not_checked"));
    }
    if (!(row.person_emails && row.person_emails.length)) reasons.person_emails = reasons.role_emails || "none_found";
    if (!row.email_guess) reasons.email_guess = row.content_checked ? "no_owner_name" : (reasons.role_emails || "not_checked");
    const socials = row.socials || {};
    if (!socials.linkedin && !socials.instagram && !socials.facebook && !socials.whatsapp && !socials.tiktok && !socials.snapchat && !socials.x) {
      reasons.socials = row.content_checked || row.place_checked ? "none_found" : "not_checked";
    }
    if (!row.hours) reasons.hours = row.hours_checked ? "not_on_listing" : "not_checked";
    return reasons;
  }

  function text(reasons) {
    return Object.keys(reasons || {}).map(function (key) { return key + ": " + reasons[key]; }).join("; ");
  }

  return { explain: explain, text: text };
});
