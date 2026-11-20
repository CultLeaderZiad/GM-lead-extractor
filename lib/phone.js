/*
 * Phone normalisation to E.164.
 * Subscriber digits are only kept when they were present in the input.
 * A country calling code is added only when the national number matches
 * that country's numbering plan, or when the calling code was already dialled.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.LeadPhone = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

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
    return {
      e164: "",
      type: "",
      country: "",
      countryLabel: "",
      callingCode: "",
      raw: raw || "",
      valid: false
    };
  }

  const LABELS = {
    AE: "UAE",
    SA: "Saudi Arabia",
    KW: "Kuwait",
    QA: "Qatar",
    BH: "Bahrain",
    OM: "Oman",
    EG: "Egypt",
    US: "United States",
    CA: "Canada",
    NANP: "US/CA",
    GB: "United Kingdom",
    FR: "France",
    DE: "Germany",
    IN: "India",
    PK: "Pakistan",
    JO: "Jordan",
    LB: "Lebanon",
    IQ: "Iraq",
    TR: "Turkey",
    AU: "Australia",
    SG: "Singapore",
    MY: "Malaysia",
    ZA: "South Africa"
  };

  function classifyUae(national) {
    if (national.length === 9 && national.startsWith("5")) return "mobile";
    if (national.length === 8 && /^[234679]/.test(national)) return "landline";
    return "";
  }

  function classifySaudi(national) {
    if (national.length === 9 && national.startsWith("5")) return "mobile";
    if (national.length === 9 && national.startsWith("1")) return "landline";
    return "";
  }

  function classifyEgypt(national) {
    if (national.length === 10 && /^1(?:0|1|2|5)/.test(national)) return "mobile";
    if (national.length === 9 && national.startsWith("2")) return "landline";
    if ((national.length === 8 || national.length === 9) && /^[3-9]/.test(national)) return "landline";
    return "";
  }

  function classifyByFirst(national, mobileFirst, landlineFirst) {
    const first = national[0] || "";
    if (mobileFirst.indexOf(first) !== -1) return "mobile";
    if (landlineFirst.indexOf(first) !== -1) return "landline";
    return "";
  }

  function acceptWithTrunk(digits, acceptNational) {
    let national = digits;
    if (national.startsWith("0")) national = national.slice(1);
    return acceptNational(national) ? national : null;
  }

  const PLANS = {
    AE: {
      calling: "971",
      nationalLengths: [8, 9],
      classify: classifyUae,
      acceptLocal(digits) {
        return acceptWithTrunk(digits, function (national) {
          if (national.length === 9 && national.startsWith("5")) return true;
          if (national.length === 8 && /^[234679]/.test(national)) return true;
          return false;
        });
      }
    },
    SA: {
      calling: "966",
      nationalLengths: [9],
      classify: classifySaudi,
      acceptLocal(digits) {
        return acceptWithTrunk(digits, function (national) {
          return national.length === 9;
        });
      }
    },
    KW: {
      calling: "965",
      nationalLengths: [8],
      classify(national) {
        return classifyByFirst(national, "4569", "2");
      },
      acceptLocal(digits) {
        return digits.length === 8 && !digits.startsWith("0") ? digits : null;
      }
    },
    QA: {
      calling: "974",
      nationalLengths: [8],
      classify(national) {
        return classifyByFirst(national, "3567", "4");
      },
      acceptLocal(digits) {
        return digits.length === 8 && !digits.startsWith("0") ? digits : null;
      }
    },
    BH: {
      calling: "973",
      nationalLengths: [8],
      classify(national) {
        return classifyByFirst(national, "36", "1");
      },
      acceptLocal(digits) {
        return digits.length === 8 && !digits.startsWith("0") ? digits : null;
      }
    },
    OM: {
      calling: "968",
      nationalLengths: [8],
      classify(national) {
        return classifyByFirst(national, "79", "2");
      },
      acceptLocal(digits) {
        return digits.length === 8 && !digits.startsWith("0") ? digits : null;
      }
    },
    EG: {
      calling: "20",
      nationalLengths: [8, 9, 10],
      classify: classifyEgypt,
      acceptLocal(digits) {
        return acceptWithTrunk(digits, function (national) {
          if (national.length === 10 && /^1(?:0|1|2|5)/.test(national)) return true;
          if (national.length === 9 && national.startsWith("2")) return true;
          if ((national.length === 8 || national.length === 9) && /^[3-9]/.test(national)) return true;
          return false;
        });
      }
    }
  };

  const OTHER_CALLING = {
    "44": "GB",
    "33": "FR",
    "49": "DE",
    "91": "IN",
    "92": "PK",
    "962": "JO",
    "961": "LB",
    "964": "IQ",
    "90": "TR",
    "61": "AU",
    "65": "SG",
    "60": "MY",
    "27": "ZA",
    "1": "NANP"
  };

  function isNanpNational(national) {
    return national.length === 10 && /^[2-9]\d{2}[2-9]\d{6}$/.test(national);
  }

  function finish(country, national) {
    const plan = PLANS[country];
    const calling = plan ? plan.calling : "";
    const type = plan ? plan.classify(national) : "";
    return {
      e164: "+" + calling + national,
      type: type,
      country: country,
      countryLabel: LABELS[country] || country,
      callingCode: calling,
      valid: true
    };
  }

  function finishNanp(national, hint) {
    const country = hint === "CA" ? "CA" : hint === "US" ? "US" : "NANP";
    return {
      e164: "+1" + national,
      type: "",
      country: country,
      countryLabel: LABELS[country] || "US/CA",
      callingCode: "1",
      valid: true
    };
  }

  function finishOther(country, calling, national) {
    return {
      e164: "+" + calling + national,
      type: "",
      country: country,
      countryLabel: LABELS[country] || "",
      callingCode: calling,
      valid: true
    };
  }

  function knownCallingEntries() {
    const entries = [];
    Object.keys(PLANS).forEach(function (code) {
      entries.push({ calling: PLANS[code].calling, country: code, kind: "plan" });
    });
    Object.keys(OTHER_CALLING).forEach(function (calling) {
      entries.push({ calling: calling, country: OTHER_CALLING[calling], kind: "other" });
    });
    entries.sort(function (a, b) {
      return b.calling.length - a.calling.length;
    });
    return entries;
  }

  const CALLING_ENTRIES = knownCallingEntries();

function canonicalNational(country, national) {
  const plan = PLANS[country];
  if (plan.nationalLengths.includes(national.length)) return national;
  if ((country === "AE" || country === "SA" || country === "EG") && national.startsWith("0")) {
    const stripped = national.slice(1);
    if (plan.nationalLengths.includes(stripped.length)) return stripped;
  }
  return null;
}

function fromInternationalDigits(digits) {
  for (let i = 0; i < CALLING_ENTRIES.length; i++) {
    const entry = CALLING_ENTRIES[i];
    if (!digits.startsWith(entry.calling)) continue;
    if (entry.kind === "plan") {
      const national = canonicalNational(entry.country, digits.slice(entry.calling.length));
      if (!national) return null;
      return Object.assign(finish(entry.country, national), { raw: "" });
    }
    const national = digits.slice(entry.calling.length);
    if (entry.country === "NANP") {
      if (!isNanpNational(national)) return null;
      return Object.assign(finishNanp(national, ""), { raw: "" });
    }
    if (national.length < 6 || entry.calling.length + national.length > 15) return null;
    return Object.assign(finishOther(entry.country, entry.calling, national), { raw: "" });
  }
    if (digits.length >= 8 && digits.length <= 15) {
      return {
        e164: "+" + digits,
        type: "",
        country: "",
        countryLabel: "",
        callingCode: "",
        raw: "",
        valid: true
      };
    }
    return null;
  }

function tryImplicitCountry(digits, hint) {
  const ordered = ["AE", "SA", "KW", "QA", "BH", "OM"];
  for (let i = 0; i < ordered.length; i++) {
    const code = ordered[i];
    const plan = PLANS[code];
    if (!digits.startsWith(plan.calling)) continue;
    const national = canonicalNational(code, digits.slice(plan.calling.length));
    if (!national) return { matched: true, result: null };
    return { matched: true, result: finish(code, national) };
  }
  if (digits.startsWith("20")) {
    const national = canonicalNational("EG", digits.slice(2));
    if (national) {
      const ambiguousNanp = digits.length === 10 && isNanpNational(digits);
      if (ambiguousNanp && hint !== "EG") return { matched: false, result: null };
      return { matched: true, result: finish("EG", national) };
    }
  }
  return { matched: false, result: null };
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

    if (international) return fromInternationalDigits(digits);

    const implicit = tryImplicitCountry(digits, hint);
    if (implicit.matched) return implicit.result;

    if (hint && PLANS[hint]) {
      const national = PLANS[hint].acceptLocal(digits);
      if (!national) return null;
      return finish(hint, national);
    }

    if (!hint || hint === "US" || hint === "CA" || hint === "NANP") {
      const nanpHint = hint === "CA" ? "CA" : hint === "US" ? "US" : "";
      if (digits.length === 10 && isNanpNational(digits)) return finishNanp(digits, nanpHint);
      if (digits.length === 11 && digits.startsWith("1") && isNanpNational(digits.slice(1))) {
        return finishNanp(digits.slice(1), nanpHint);
      }
    }
    return null;
  }

  function compactCandidate(candidate) {
    const trimmed = candidate.trim();
    const hasPlus = trimmed.startsWith("+");
    const digits = trimmed.replace(/[^\d]/g, "");
    if (!digits) return "";
    return hasPlus ? "+" + digits : digits;
  }

  function candidatesFrom(ascii) {
    const matches = ascii.match(/(?:\+|00)?\d(?:[\s().-]*\d){6,20}/g) || [];
    return matches;
  }

  function normalizePhone(input, context) {
    const raw = String(input ?? "").trim();
    if (!raw || raw === "-" || raw === "--") return emptyResult(raw);
    const hint = inferCountry(context || {});
    const ascii = toAsciiDigits(raw).replace(/^tel:/i, "");
    const list = candidatesFrom(ascii);
    if (!list.length) return emptyResult(raw);
    for (let i = 0; i < list.length; i++) {
      const parsed = parseCompact(compactCandidate(list[i]), hint);
      if (parsed && parsed.valid && parsed.e164) {
        parsed.raw = raw;
        return parsed;
      }
    }
    return emptyResult(raw);
  }

  const GL = {
    ae: "AE",
    sa: "SA",
    kw: "KW",
    qa: "QA",
    bh: "BH",
    om: "OM",
    eg: "EG",
    us: "US",
    ca: "CA",
    gb: "GB",
    uk: "GB"
  };

  function hasLatin(text, phrase) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    return new RegExp("(?:^|[^a-z0-9])" + escaped + "(?:[^a-z0-9]|$)", "i").test(text);
  }

  const CITY_RULES = [
    { code: "AE", weight: 5, phrases: ["united arab emirates", "u.a.e", "uae", "الامارات", "الإمارات"] },
    { code: "AE", weight: 3, phrases: ["dubai", "abu dhabi", "abudhabi", "sharjah", "ajman", "ras al khaimah", "fujairah", "umm al quwain", "al ain", "دبي", "ابوظبي", "أبوظبي", "أبو ظبي", "الشارقة", "عجمان", "رأس الخيمة", "الفجيرة", "أم القيوين", "العين"] },
    { code: "SA", weight: 5, phrases: ["saudi arabia", "kingdom of saudi", "ksa", "السعودية"] },
    { code: "SA", weight: 3, phrases: ["riyadh", "jeddah", "jedda", "makkah", "mecca", "madinah", "medina", "dammam", "khobar", "al khobar", "dhahran", "taif", "tabuk", "abha", "jubail", "neom", "الرياض", "جدة", "جده", "مكة", "مكه", "المدينة", "الدمام", "الخبر", "الظهران"] },
    { code: "KW", weight: 5, phrases: ["kuwait", "الكويت"] },
    { code: "KW", weight: 3, phrases: ["hawalli", "salmiya", "حولي", "السالمية"] },
    { code: "QA", weight: 5, phrases: ["qatar", "قطر"] },
    { code: "QA", weight: 3, phrases: ["doha", "lusail", "al wakrah", "الدوحة", "لوسيل"] },
    { code: "BH", weight: 5, phrases: ["bahrain", "البحرين"] },
    { code: "BH", weight: 3, phrases: ["manama", "muharraq", "riffa", "المنامة", "المحرق", "الرفاع"] },
    { code: "OM", weight: 5, phrases: ["oman", "سلطنة عمان"] },
    { code: "OM", weight: 3, phrases: ["muscat", "salalah", "sohar", "nizwa", "مسقط", "صلالة", "صحار", "نزوى", "نزوى"] },
    { code: "EG", weight: 5, phrases: ["egypt", "مصر"] },
    { code: "EG", weight: 3, phrases: ["cairo", "giza", "القاهرة", "الجيزة", "الإسكندرية"] },
    { code: "US", weight: 5, phrases: ["united states", "u.s.a", "usa"] },
    { code: "CA", weight: 5, phrases: ["canada"] },
    { code: "GB", weight: 5, phrases: ["united kingdom"] }
  ];

  function inferCountry(context) {
    const source = context || {};
    const scores = {};
    function add(code, weight) {
      if (!code || !weight) return;
      scores[code] = (scores[code] || 0) + weight;
    }

    const hint = String(source.countryHint || "").trim().toUpperCase();
    if (hint === "NANP") return "US";
    if (hint && (LABELS[hint] || PLANS[hint])) return hint;

    const url = String(source.url || "");
    const glMatch = url.match(/[?&#]gl=([a-z]{2})\b/i);
    if (glMatch) add(GL[glMatch[1].toLowerCase()], 6);

    const text = [source.searchText, source.address, source.url].filter(Boolean).join(" \n ");
    if (text) {
      for (let i = 0; i < CITY_RULES.length; i++) {
        const rule = CITY_RULES[i];
        for (let p = 0; p < rule.phrases.length; p++) {
          const phrase = rule.phrases[p];
          const hit = /[a-z]/i.test(phrase) ? hasLatin(text, phrase) : text.includes(phrase);
          if (hit) {
            add(rule.code, rule.weight);
            break;
          }
        }
      }
      if (/,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b/.test(text)) {
        add("US", 4);
      }
      if (/,\s*(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE|YT|NT|NU)\b/.test(text)) add("CA", 4);
    }

    const ranked = Object.keys(scores).map(function (code) {
      return { code: code, score: scores[code] };
    }).sort(function (a, b) {
      return b.score - a.score;
    });
    if (!ranked.length) return "";
    if (ranked.length > 1 && ranked[0].score === ranked[1].score) return "";
    return ranked[0].code;
  }

  return {
    toAsciiDigits: toAsciiDigits,
    normalizePhone: normalizePhone,
    inferCountry: inferCountry,
    LABELS: LABELS,
    PLANS: PLANS
  };
});
