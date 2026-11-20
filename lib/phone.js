/*
 * E.164 normalisation driven by config/phone-plans.json.
 * A national number is accepted only when it matches a type rule.
 * Digits that were not in the input are never added.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.LeadPhone = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

  function plans() {
    return LeadConfig.get().phonePlans;
  }

  function geo() {
    return LeadConfig.get().geo;
  }

  function toAsciiDigits(value) {
    const text = String(value ?? "");
    let out = "";
    for (const ch of text) {
      let index = ARABIC_DIGITS.indexOf(ch);
      if (index < 0) index = PERSIAN_DIGITS.indexOf(ch);
      out += index >= 0 ? String(index) : ch;
    }
    return out;
  }

  function emptyResult(raw) {
    return { e164: "", type: "", country: "", countryLabel: "", callingCode: "", raw: raw || "", valid: false };
  }

  function matchType(plan, national) {
    const types = plan.types || [];
    for (let i = 0; i < types.length; i++) {
      const rule = types[i];
      if (rule.lengths && rule.lengths.indexOf(national.length) === -1) continue;
      if (rule.prefixes && !rule.prefixes.some(function (prefix) { return national.startsWith(prefix); })) continue;
      if (rule.pattern && !(new RegExp(rule.pattern).test(national))) continue;
      return rule.type;
    }
    return "";
  }

  function matchLocal(plan, digits) {
    if (plan.trunk && digits.startsWith(plan.trunk)) {
      const stripped = digits.slice(plan.trunk.length);
      const typed = matchType(plan, stripped);
      if (typed) return { national: stripped, type: typed };
    }
    const typed = matchType(plan, digits);
    if (typed) return { national: digits, type: typed };
    return null;
  }

  function finish(code, plan, national, type) {
    return {
      e164: "+" + plan.calling + national,
      type: type,
      country: code,
      countryLabel: plan.label,
      callingCode: plan.calling,
      valid: true
    };
  }

  function nanpOk(national) {
    const nanp = plans().nanp;
    if (national.length !== nanp.national_length) return false;
    const npa = national.slice(0, 3);
    const nxx = national.slice(3, 6);
    return new RegExp(nanp.npa_pattern).test(npa) && new RegExp(nanp.nxx_pattern).test(nxx);
  }

  function finishNanp(national, hint) {
    const labels = plans().nanp.labels;
    const country = hint === "CA" ? "CA" : hint === "US" ? "US" : "NANP";
    return {
      e164: "+1" + national,
      type: "",
      country: country,
      countryLabel: labels[country] || labels.NANP,
      callingCode: "1",
      valid: true
    };
  }

  function callingEntries() {
    const list = Object.keys(plans().countries).map(function (code) {
      return { code: code, calling: plans().countries[code].calling, kind: "plan" };
    });
    list.push({ code: "NANP", calling: plans().nanp.calling, kind: "nanp" });
    list.sort(function (a, b) { return b.calling.length - a.calling.length; });
    return list;
  }

  function fromInternational(digits, allowGeneric) {
    const entries = callingEntries();
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!digits.startsWith(entry.calling)) continue;
      const national = digits.slice(entry.calling.length);
      if (entry.kind === "nanp") {
        if (!nanpOk(national)) return { matched: true, result: null };
        return { matched: true, result: finishNanp(national, "") };
      }
      const plan = plans().countries[entry.code];
      let body = national;
      let type = matchType(plan, body);
      if (!type && plan.trunk && body.startsWith(plan.trunk)) {
        body = body.slice(plan.trunk.length);
        type = matchType(plan, body);
      }
      if (!type) return { matched: true, result: null };
      return { matched: true, result: finish(entry.code, plan, body, type) };
    }
    if (allowGeneric && digits.length >= 8 && digits.length <= 15) {
      return {
        matched: true,
        result: { e164: "+" + digits, type: "", country: "", countryLabel: "", callingCode: "", valid: true }
      };
    }
    return { matched: false, result: null };
  }

  function prefixLength(code, national) {
    if (code === "NANP") return 0;
    const plan = plans().countries[code];
    let best = 0;
    (plan.types || []).forEach(function (rule) {
      (rule.prefixes || []).forEach(function (prefix) {
        if (national.startsWith(prefix) && prefix.length > best) best = prefix.length;
      });
    });
    return best;
  }

  function chooseLocal(digits, skipCode) {
    const found = [];
    Object.keys(plans().countries).forEach(function (code) {
      if (code === skipCode) return;
      const hit = matchLocal(plans().countries[code], digits);
      if (hit) found.push({ code: code, hit: hit, prefixLength: prefixLength(code, hit.national) });
    });
    const nanp = nanpOk(digits) ? { code: "NANP", hit: { national: digits, type: "" }, prefixLength: 0 } : null;
    found.sort(function (a, b) { return b.prefixLength - a.prefixLength; });
    if (nanp && (!found.length || found[0].prefixLength <= 1)) return nanp;
    if (!found.length) return null;
    if (found.length > 1 && found[0].prefixLength === found[1].prefixLength) return null;
    return found[0];
  }

  function parseCompact(compact, hint) {
    if (!compact) return null;
    let international = false;
    let digits = compact;
    if (digits.startsWith("+")) {
      international = true;
      digits = digits.slice(1);
    } else if (digits.startsWith("00")) {
      international = true;
      digits = digits.slice(2);
    }
    if (!/^\d+$/.test(digits) || digits.length < 7 || digits.length > 15) return null;
    if (international) {
      const parsed = fromInternational(digits, true);
      return parsed.result;
    }
    const implicit = fromInternational(digits, false);
    if (implicit.result && implicit.result.e164) return implicit.result;
    if (hint === "US" || hint === "CA" || hint === "NANP") {
      if (digits.length === 11 && digits.startsWith("1") && nanpOk(digits.slice(1))) return finishNanp(digits.slice(1), hint === "NANP" ? "" : hint);
      if (nanpOk(digits)) return finishNanp(digits, hint === "NANP" ? "" : hint);
      return null;
    }
    if (hint && plans().countries[hint]) {
      const hit = matchLocal(plans().countries[hint], digits);
      if (hit) return finish(hint, plans().countries[hint], hit.national, hit.type);
      const crossed = chooseLocal(digits, hint);
      if (crossed && crossed.code !== "NANP" && crossed.prefixLength >= 3) {
        return finish(crossed.code, plans().countries[crossed.code], crossed.hit.national, crossed.hit.type);
      }
      return null;
    }
    const chosen = chooseLocal(digits, "");
    if (!chosen) return null;
    if (chosen.code === "NANP") return finishNanp(chosen.hit.national, "");
    return finish(chosen.code, plans().countries[chosen.code], chosen.hit.national, chosen.hit.type);
  }

  function compactCandidate(candidate) {
    const trimmed = candidate.trim();
    const hasPlus = trimmed.startsWith("+");
    const digits = trimmed.replace(/[^\d]/g, "");
    if (!digits) return "";
    return hasPlus ? "+" + digits : digits;
  }

  function normalizePhone(input, context) {
    const raw = String(input ?? "").trim();
    if (!raw || raw === "-" || raw === "--") return emptyResult(raw);
    const hint = inferCountry(context || {});
    const ascii = toAsciiDigits(raw).replace(/^tel:/i, "");
    const list = ascii.match(/(?:\+|00)?\d(?:[\s().-]*\d){6,20}/g) || [];
    for (let i = 0; i < list.length; i++) {
      const parsed = parseCompact(compactCandidate(list[i]), hint);
      if (parsed && parsed.valid && parsed.e164) {
        parsed.raw = raw;
        return parsed;
      }
    }
    return emptyResult(raw);
  }

  function hasPhrase(text, phrase) {
    if (!/[a-z]/i.test(phrase)) return text.includes(phrase);
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    return new RegExp("(?:^|[^a-z0-9])" + escaped + "(?:[^a-z0-9]|$)", "i").test(text);
  }

  function inferCountry(context) {
    const source = context || {};
    const scores = {};
    function add(code, weight) {
      if (!code || !weight) return;
      scores[code] = (scores[code] || 0) + weight;
    }
    const hint = String(source.countryHint || "").trim().toUpperCase();
    if (hint === "NANP") return "US";
    if (hint && (plans().countries[hint] || hint === "US" || hint === "CA" || hint === "GB")) return hint;

    const url = String(source.url || "");
    const glMatch = url.match(/[?&#]gl=([a-z]{2})\b/i);
    if (glMatch) add(geo().gl[glMatch[1].toLowerCase()], 6);
    Object.keys(geo().domains || {}).forEach(function (domain) {
      if (url.indexOf(domain) !== -1) add(geo().domains[domain], 4);
    });

    const text = [source.searchText, source.address, source.url].filter(Boolean).join(" \n ");
    if (text) {
      (geo().places || []).forEach(function (place) {
        for (let i = 0; i < place.phrases.length; i++) {
          if (hasPhrase(text, place.phrases[i])) {
            add(place.code, place.weight);
            break;
          }
        }
      });
      const states = (geo().us_states || []).join("|");
      const provinces = (geo().ca_provinces || []).join("|");
      if (states && new RegExp(",\\s*(?:" + states + ")\\b").test(text)) add("US", 4);
      if (provinces && new RegExp(",\\s*(?:" + provinces + ")\\b").test(text)) add("CA", 4);
    }
    const ranked = Object.keys(scores).map(function (code) {
      return { code: code, score: scores[code] };
    }).sort(function (a, b) { return b.score - a.score; });
    if (!ranked.length) return "";
    if (ranked.length > 1 && ranked[0].score === ranked[1].score) return "";
    return ranked[0].code;
  }

  function countryLabel(code) {
    if (!code) return "";
    if (plans().countries[code]) return plans().countries[code].label;
    if (plans().nanp.labels[code]) return plans().nanp.labels[code];
    return code;
  }

  function resolveCountry(lead) {
    const phoneCode = lead && lead.phone_country_code;
    if (phoneCode) return { code: phoneCode, label: lead.phone_country || countryLabel(phoneCode), source: "phone" };
    const addressHit = inferCountry({ address: lead && lead.address, searchText: "" });
    if (addressHit) return { code: addressHit, label: countryLabel(addressHit), source: "address" };
    const searchHit = inferCountry({ searchText: (lead && (lead.search_text || lead.query)) || "", countryHint: lead && lead.country_hint, url: lead && lead.profile });
    if (searchHit) return { code: searchHit, label: countryLabel(searchHit), source: lead && lead.country_hint ? "search" : "search" };
    if (lead && lead.country_hint) return { code: lead.country_hint, label: countryLabel(lead.country_hint), source: "search" };
    return { code: "", label: "", source: "" };
  }

  return {
    toAsciiDigits: toAsciiDigits,
    normalizePhone: normalizePhone,
    inferCountry: inferCountry,
    resolveCountry: resolveCountry,
    countryLabel: countryLabel
  };
});
