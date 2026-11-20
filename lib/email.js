/*
 * Email classification, bounded same-site page selection, and one unverified
 * pattern guess. Guesses are never added to the verified email lists.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.LeadEmail = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ROLE_WORDS = [
    "info", "sales", "support", "contact", "hello", "admin", "administrator",
    "office", "enquiries", "inquiries", "enquiry", "inquiry", "help", "service",
    "services", "team", "careers", "jobs", "hr", "billing", "accounts",
    "accounting", "finance", "marketing", "press", "media", "newsletter",
    "booking", "bookings", "reservations", "reservation", "appointments",
    "appointment", "reception", "frontdesk", "customerservice", "customercare",
    "webmaster", "postmaster", "mail", "email", "general", "feedback", "orders",
    "order", "shop", "store", "privacy", "legal", "compliance", "operations",
    "ops", "partners", "partner", "wholesale", "export", "imports", "import",
    "procurement", "purchasing", "tenders", "tender", "projects", "project",
    "business", "commercial", "corporate", "headoffice", "secretary",
    "management", "ceo", "cfo", "coo", "cto", "gm", "director", "owner",
    "founder", "manager", "managers", "customersupport", "techsupport",
    "itsupport", "noreply", "recruitment", "recruiting", "talent", "staff",
    "pr", "it", "ap", "bd", "bizdev", "whatsapp", "social", "main", "desk",
    "contactus", "infodesk", "salesdept", "salesteam", "supportteam"
  ];

  const ROLE_SET = new Set(ROLE_WORDS);

  const EXACT_BLACKLIST = new Set([
    "ziadbattor@gmail.com",
    "cultleaderziad@gmail.com",
    "team@latofonts.com",
    "ziad.sabry.dev@gmail.com",
    "cultleaderzoz.dev@gmail.com",
    "exemple@exemple.com",
    "guest@example.com",
    "email@email.com",
    "info@yoursite.com",
    "mail@yourdomain.com",
    "info@example.com",
    "contact@mysite.com",
    "example@example.com",
    "example@domain.com",
    "example@mysite.com",
    "email@example.com",
    "email@domain.com",
    "info@companyname.com",
    "name@email.com",
    "name@domain.com",
    "myself@mycompany.com",
    "youremail@gmail.com",
    "example@mail.com",
    "test@test.com",
    "you@email.com",
    "email@company.com",
    "example@email.com",
    "user@domain.com",
    "admin@localhost",
    "email@yoursite.com",
    "webmaster@localhost",
    "john@smith.com",
    "placehoder@mail.com",
    "contacts@company.com",
    "info@mysite.com",
    "noreply@google.com",
    "support@google.com",
    "accounts-noreply@google.com",
    "filler@godaddy.com",
    "support@webador.com"
  ]);

  const BLOCKED_DOMAIN_PARTS = [
    "accounts.google.com",
    "support.google.com",
    "policies.google.com",
    "googletagmanager.com",
    "googleanalytics.com",
    "googlesyndication.com",
    "doubleclick.net",
    "wixpress.com",
    "wix.com",
    "squarespace.com",
    "wordpress.com",
    "webador.com",
    "weebly.com",
    "godaddy.com",
    "bluehost.com",
    "hostgator.com",
    "wpengine.com",
    "kinsta.cloud",
    "kinsta.com",
    "sentry.io",
    "bugsnag.com",
    "example.com",
    "test.com",
    "placeholder.com",
    "sample.com",
    "dummy.com",
    "yoursite.com",
    "mysite.com",
    "companyname.com",
    "localhost"
  ];

  const JUNK_PATTERNS = [
    /noreply/i,
    /no-reply/i,
    /donotreply/i,
    /mailer-daemon/i,
    /postmaster/i,
    /@\d+x\./i,
    /\.(png|jpe?g|gif|svg|webp|ico|bmp|css|js)$/i,
    /^www\./i,
    /@@/,
    /\s/
  ];

  const PATH_KEYS = [
    "contact", "contact-us", "contactus", "about", "about-us", "aboutus",
    "team", "our-team", "ourteam", "management", "leadership", "people", "staff",
    "اتصل", "تواصل", "من-نحن", "من_نحن", "عن-الشركة", "فريق", "الإدارة", "الادارة", "القيادة"
  ];

  const GUESSED_PATHS = [
    "/contact",
    "/contact-us",
    "/contactus",
    "/about",
    "/about-us",
    "/aboutus",
    "/team",
    "/our-team",
    "/management",
    "/leadership",
    "/اتصل-بنا",
    "/تواصل-معنا",
    "/من-نحن",
    "/فريقنا",
    "/الإدارة",
    "/القيادة"
  ];

  const TITLE_RULES = [
    { re: /general manager/i, label: "General Manager", priority: 2 },
    { re: /managing director/i, label: "Managing Director", priority: 2 },
    { re: /chief executive officer/i, label: "CEO", priority: 2 },
    { re: /\bceo\b/i, label: "CEO", priority: 2 },
    { re: /\bco-founder\b/i, label: "Co-founder", priority: 1 },
    { re: /\bfounder\b/i, label: "Founder", priority: 1 },
    { re: /\bco-owner\b/i, label: "Co-owner", priority: 1 },
    { re: /\bproprietor\b/i, label: "Proprietor", priority: 1 },
    { re: /\bowner\b/i, label: "Owner", priority: 1 },
    { re: /\bchairman\b/i, label: "Chairman", priority: 3 },
    { re: /\bpresident\b/i, label: "President", priority: 3 },
    { re: /\bprincipal\b/i, label: "Principal", priority: 3 },
    { re: /\bpartner\b/i, label: "Partner", priority: 3 },
    { re: /\bdirector\b/i, label: "Director", priority: 3 },
    { re: /\bmanager\b/i, label: "Manager", priority: 3 },
    { re: /المدير العام/, label: "المدير العام", priority: 2 },
    { re: /مدير عام/, label: "مدير عام", priority: 2 },
    { re: /المدير التنفيذي/, label: "المدير التنفيذي", priority: 2 },
    { re: /مدير تنفيذي/, label: "مدير تنفيذي", priority: 2 },
    { re: /المالك/, label: "المالك", priority: 1 },
    { re: /المؤسس/, label: "المؤسس", priority: 1 },
    { re: /الشريك/, label: "الشريك", priority: 3 },
    { re: /المدير/, label: "المدير", priority: 3 }
  ];

  const NAME_STOP = new Set([
    "contact", "contacts", "about", "home", "menu", "read", "more", "click",
    "here", "email", "emails", "phone", "address", "welcome", "our", "team",
    "management", "leadership", "the", "company", "llc", "ltd", "inc", "follow",
    "share", "subscribe", "privacy", "policy", "copyright", "all", "rights",
    "reserved", "view", "profile", "learn", "get", "touch", "call", "today",
    "business", "hours", "location", "services", "service", "open", "closed",
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
    "general", "manager", "director", "owner", "founder", "office", "sales",
    "support", "info", "hello", "admin", "staff", "people", "meet", "us",
    "page", "website", "click", "send", "message", "whatsapp", "facebook",
    "instagram", "linkedin", "download", "login", "sign", "book", "now"
  ]);

  const PARTICLES = new Set(["al", "el", "bin", "ibn", "abu", "abd", "abdul", "van", "von", "de", "da", "di", "st"]);

  function decodeEntities(value) {
    return String(value || "")
      .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
        const code = parseInt(hex, 16);
        return code ? String.fromCodePoint(code) : _;
      })
      .replace(/&#(\d+);/g, function (_, num) {
        const code = parseInt(num, 10);
        return code ? String.fromCodePoint(code) : _;
      })
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, "\"")
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">");
  }

  function stripScripts(html) {
    return String(html || "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ");
  }

  function stripTags(html) {
    return decodeEntities(String(html || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  }

  function textBlocks(html) {
    let text = stripScripts(html);
    text = text.replace(/<br\s*\/?>/gi, "\n");
    text = text.replace(/<\/(p|div|li|tr|h[1-6]|section|article|td|th|header|footer|figcaption)>/gi, "\n");
    text = text.replace(/<[^>]+>/g, " ");
    text = decodeEntities(text);
    text = text.replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n");
    text = text.replace(/[ \t]{2,}/g, " ");
    text = text.replace(/\[at\]|\(at\)/gi, "@").replace(/\[dot\]|\(dot\)/gi, ".");
    return text;
  }

  function isValidBusinessEmail(email) {
    if (!email || typeof email !== "string") return false;
    const value = email.toLowerCase().trim();
    if (value.length < 6 || value.length > 120) return false;
    if (EXACT_BLACKLIST.has(value)) return false;
    if (JUNK_PATTERNS.some(function (pattern) { return pattern.test(value); })) return false;
    const parts = value.split("@");
    if (parts.length !== 2) return false;
    const local = parts[0];
    const domain = parts[1];
    if (local.length < 2 || local.length > 64) return false;
    if (!/^[a-z0-9](?:[a-z0-9._+-]*[a-z0-9])?$/.test(local) && !/^[a-z0-9]{2,}$/.test(local)) return false;
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return false;
    if (domain.startsWith(".") || domain.endsWith(".") || domain.indexOf("..") !== -1) return false;
    if (BLOCKED_DOMAIN_PARTS.some(function (blocked) {
      return domain === blocked || domain.endsWith("." + blocked);
    })) {
      return false;
    }
    if (/^(dev|test|staging)\./.test(domain) || domain.includes(".staging.") || domain.includes("localhost")) return false;
    return true;
  }

  function localIsRole(local) {
    const value = String(local || "").toLowerCase();
    if (ROLE_SET.has(value)) return true;
    for (let i = 0; i < ROLE_WORDS.length; i++) {
      const word = ROLE_WORDS[i];
      if (word.length < 2 || value.length <= word.length) continue;
      if (!value.startsWith(word)) continue;
      const rest = value.slice(word.length);
      if (/^\d+$/.test(rest) || /^[._-]/.test(rest)) return true;
    }
    return false;
  }

  function classifyEmail(email) {
    if (!isValidBusinessEmail(email)) return "invalid";
    const local = email.toLowerCase().split("@")[0];
    return localIsRole(local) ? "role" : "person";
  }

  function cleanEmailToken(token) {
    return decodeEntities(token)
      .replace(/\[at\]|\(at\)|\sat\s/gi, "@")
      .replace(/\[dot\]|\(dot\)|\sdot\s/gi, ".")
      .replace(/^mailto:/i, "")
      .replace(/\s+/g, "")
      .replace(/^[^a-z0-9]+/i, "")
      .replace(/[^a-z0-9.]+$/i, "")
      .replace(/^www\./i, "")
      .toLowerCase()
      .trim();
  }

  function findTitle(text) {
    for (let i = 0; i < TITLE_RULES.length; i++) {
      if (TITLE_RULES[i].re.test(text)) return TITLE_RULES[i];
    }
    return null;
  }

  function acceptableName(name) {
    const tokens = name.split(/\s+/).filter(Boolean);
    if (tokens.length < 2 || tokens.length > 5) return false;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i].replace(/^[.'’-]+|[.'’-]+$/g, "");
      const key = token.toLowerCase().replace(/[^a-z\u0600-\u06FF]/g, "");
      if (!key) return false;
      if (PARTICLES.has(key)) continue;
      if (NAME_STOP.has(key)) return false;
      if (/[a-z]/i.test(token) && token[0] === token[0].toLowerCase()) return false;
    }
    return true;
  }

  function withoutTitles(text) {
    let value = String(text || "");
    TITLE_RULES.forEach(function (rule) {
      value = value.replace(rule.re, " ");
    });
    return value;
  }

  function findName(text) {
    const source = withoutTitles(text).replace(/\s+/g, " ").trim();
    const latin = source.match(/\b[A-Z][a-zA-Z'’.-]{1,}(?:\s+(?:Al|El|Bin|Ibn|Abu|Abd|Abdul|Van|Von|De|Da|Di)\s+[A-Z][a-zA-Z'’.-]{1,}|[A-Z][a-zA-Z'’.-]{1,}){1,3}\b/g) || [];
    for (let i = 0; i < latin.length; i++) {
      const candidate = latin[i].trim();
      if (acceptableName(candidate)) return candidate;
    }
    const arabic = source.match(/[\u0600-\u06FF]{2,}(?:\s+[\u0600-\u06FF]{2,}){1,4}/g) || [];
    for (let i = 0; i < arabic.length; i++) {
      const candidate = arabic[i].trim();
      if (findTitle(candidate)) continue;
      if (candidate.split(/\s+/).length >= 2) return candidate;
    }
    return "";
  }

  function contextAround(fullText, email) {
    const lines = fullText.split("\n");
    const needle = email.toLowerCase();
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().indexOf(needle) === -1) continue;
      return [lines[i - 2], lines[i - 1], lines[i], lines[i + 1], lines[i + 2]].filter(Boolean).join("\n");
    }
    const index = fullText.toLowerCase().indexOf(needle);
    if (index === -1) return "";
    return fullText.slice(Math.max(0, index - 180), index + email.length + 120);
  }

  function extractEmails(html) {
    const prepared = decodeEntities(stripScripts(html));
    const text = textBlocks(prepared);
    const found = [];
    const seen = new Set();
    const patterns = [
      /mailto:([a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi,
      /\b[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9.-]+\.[a-z]{2,}\b/gi,
      /\b[a-z0-9._+-]{2,}\s*(?:\[at\]|\(at\))\s*[a-z0-9.-]+\s*(?:\[dot\]|\(dot\))\s*[a-z]{2,}\b/gi
    ];
    patterns.forEach(function (pattern) {
      let match;
      const source = prepared;
      while ((match = pattern.exec(source))) {
        const cleaned = cleanEmailToken(match[1] || match[0]);
        if (!cleaned || seen.has(cleaned)) continue;
        seen.add(cleaned);
        found.push(cleaned);
        if (found.length >= 40) return;
      }
    });

    const roleEmails = [];
    const personEmails = [];
    found.forEach(function (email) {
      const kind = classifyEmail(email);
      if (kind === "role" && roleEmails.indexOf(email) === -1) roleEmails.push(email);
      if (kind === "person" && !personEmails.some(function (item) { return item.email === email; })) {
        const context = contextAround(text, email).replace(new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), " ");
        const title = findTitle(context);
        personEmails.push({
          email: email,
          name: findName(context),
          title: title ? title.label : ""
        });
      }
    });
    return { roleEmails: roleEmails, personEmails: personEmails };
  }

  function emptySocials() {
    return { linkedin: "", instagram: "", facebook: "", whatsapp: "" };
  }

  function cleanSocialUrl(raw) {
    try {
      const url = new URL(decodeEntities(raw), "https://example.com");
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
      url.hash = "";
      ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid"].forEach(function (key) {
        url.searchParams.delete(key);
      });
      return url;
    } catch (err) {
      return null;
    }
  }

  function extractSocials(html) {
    const socials = emptySocials();
    const hrefs = [];
    const hrefRe = /href\s*=\s*["']([^"']+)["']/gi;
    let match;
    const source = String(html || "");
    while ((match = hrefRe.exec(source))) hrefs.push(match[1]);
    const bare = source.match(/https?:\/\/[^\s"'<>]+/gi) || [];
    hrefs.concat(bare).forEach(function (raw) {
      const url = cleanSocialUrl(raw);
      if (!url) return;
      const host = url.hostname.replace(/^www\./, "").toLowerCase();
      const path = url.pathname || "/";
      if (!socials.linkedin && host.endsWith("linkedin.com") && /\/(in|company|school)\//i.test(path) && !/share/i.test(path)) {
        socials.linkedin = url.href;
      }
      if (!socials.instagram && host.endsWith("instagram.com")) {
        const blocked = /^\/(accounts|explore|about|developer|directory)\b/i.test(path);
        const empty = path === "/";
        if (!blocked && !empty) socials.instagram = url.href;
      }
      if (!socials.facebook && (host.endsWith("facebook.com") || host === "fb.com")) {
        const blocked = /sharer|\/dialog\/|\/plugins\/|\/share\.php/i.test(path + url.search);
        const empty = path === "/";
        if (!blocked && !empty) socials.facebook = url.href;
      }
      if (!socials.whatsapp && (host === "wa.me" || host.endsWith("whatsapp.com"))) {
        if (host === "wa.me" || /\/send/i.test(path) || host === "chat.whatsapp.com") socials.whatsapp = url.href;
      }
    });
    return socials;
  }

  function hasContactForm(html) {
    const re = /<form\b[^>]*>[\s\S]{0,6000}?<\/form>/gi;
    let match;
    while ((match = re.exec(String(html || "")))) {
      const form = match[0].toLowerCase();
      if (/type\s*=\s*["']?email["']?/.test(form)) return true;
      if (/<textarea\b/.test(form)) return true;
      if (/name\s*=\s*["'][^"']*(message|contact|enquiry|inquiry|comment)/.test(form)) return true;
      if (/contact/.test(form) && /<input\b/.test(form)) return true;
    }
    return false;
  }

  function hasBookingLink(html) {
    const source = String(html || "");
    const hrefRe = /href\s*=\s*["']([^"']+)["']/gi;
    let match;
    while ((match = hrefRe.exec(source))) {
      const raw = decodeEntities(match[1]);
      let host = "";
      let path = raw;
      try {
        const url = new URL(raw, "https://example.com");
        host = url.hostname.replace(/^www\./, "").toLowerCase();
        path = url.pathname + url.search;
      } catch (err) {
        path = raw;
      }
      if (host.endsWith("facebook.com") || host.endsWith("instagram.com")) continue;
      if (/(?:^|\/)(book(?:ing|ings)?|reserve|reservation|reservations|appointment|appointments|schedule)(?:\/|$|\?|-)/i.test(path)) return true;
      if (/حجز/.test(path)) return true;
    }
    const text = stripTags(stripScripts(source)).slice(0, 200000);
    return /book\s+(online|now|an appointment)|reserve\s+a\s+table|schedule\s+an\s+appointment|make\s+an\s+appointment|حجز\s*موعد|احجز/i.test(text);
  }

  function findOwner(html) {
    const lines = textBlocks(html).split("\n").map(function (line) { return line.trim(); }).filter(Boolean);
    let best = null;
    for (let i = 0; i < lines.length; i++) {
      const windowText = [lines[i - 1], lines[i], lines[i + 1]].filter(Boolean).join(" \n ");
      const title = findTitle(windowText);
      if (!title) continue;
      const name = findName(windowText);
      if (!name) continue;
      const candidate = { name: name, title: title.label, priority: title.priority };
      if (!best || candidate.priority < best.priority) best = candidate;
    }
    return best;
  }

  function latinFirstName(name) {
    const parts = String(name || "").split(/\s+/);
    for (let i = 0; i < parts.length; i++) {
      const clean = parts[i]
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z]/g, "")
        .toLowerCase();
      if (!clean || PARTICLES.has(clean)) continue;
      return clean;
    }
    return "";
  }

  function personCoversOwner(owner, personEmails) {
    if (!owner) return false;
    const first = latinFirstName(owner.name);
    return (personEmails || []).some(function (person) {
      if (person.name && owner.name && person.name === owner.name) return true;
      if (!first) return false;
      const local = String(person.email || "").split("@")[0];
      if (local.includes(first)) return true;
      return latinFirstName(person.name) === first;
    });
  }

  function buildUnverifiedGuess(options) {
    const owner = options && options.owner;
    const domain = String((options && options.domain) || "").toLowerCase();
    const personEmails = (options && options.personEmails) || [];
    const roleEmails = (options && options.roleEmails) || [];
    if (!owner || !owner.name || !domain || domain.indexOf(".") === -1) {
      return { email: "", status: "", name: "", title: "" };
    }
    if (personCoversOwner(owner, personEmails)) {
      return { email: "", status: "", name: "", title: "" };
    }
    const first = latinFirstName(owner.name);
    if (!first || first.length < 2 || ROLE_SET.has(first) || localIsRole(first)) {
      return { email: "", status: "", name: "", title: "" };
    }
    const email = first + "@" + domain;
    if (!isValidBusinessEmail(email)) return { email: "", status: "", name: "", title: "" };
    if (classifyEmail(email) !== "person") return { email: "", status: "", name: "", title: "" };
    if (roleEmails.indexOf(email) !== -1 || personEmails.some(function (item) { return item.email === email; })) {
      return { email: "", status: "", name: "", title: "" };
    }
    return { email: email, status: "unverified", name: owner.name, title: owner.title || "" };
  }

  function extractFromHtml(html) {
    const emails = extractEmails(html);
    const socials = extractSocials(html);
    return {
      roleEmails: emails.roleEmails,
      personEmails: emails.personEmails,
      socials: socials,
      hasContactForm: hasContactForm(html),
      hasBookingLink: hasBookingLink(html),
      owner: findOwner(html)
    };
  }

  function mergeExtractions(pages, domain) {
    const roleEmails = [];
    const personEmails = [];
    const socials = emptySocials();
    let hasContactForm = false;
    let hasBookingLink = false;
    let owner = null;
    (pages || []).forEach(function (page) {
      if (!page) return;
      (page.roleEmails || []).forEach(function (email) {
        if (roleEmails.indexOf(email) === -1) roleEmails.push(email);
      });
      (page.personEmails || []).forEach(function (person) {
        if (!personEmails.some(function (item) { return item.email === person.email; })) personEmails.push(person);
      });
      Object.keys(socials).forEach(function (key) {
        if (!socials[key] && page.socials && page.socials[key]) socials[key] = page.socials[key];
      });
      hasContactForm = hasContactForm || !!page.hasContactForm;
      hasBookingLink = hasBookingLink || !!page.hasBookingLink;
      if (page.owner && (!owner || page.owner.priority < owner.priority)) owner = page.owner;
    });
    const guess = buildUnverifiedGuess({
      owner: owner,
      domain: domain,
      personEmails: personEmails,
      roleEmails: roleEmails
    });
    return {
      roleEmails: roleEmails.slice(0, 5),
      personEmails: personEmails.slice(0, 8),
      socials: socials,
      hasContactForm: hasContactForm,
      hasBookingLink: hasBookingLink,
      owner: owner,
      emailGuess: guess.email,
      emailGuessStatus: guess.status,
      emailGuessName: guess.name,
      emailGuessTitle: guess.title
    };
  }

  function safeDecode(value) {
    try {
      return decodeURIComponent(value);
    } catch (err) {
      return value;
    }
  }

  function looksRelevant(href, text) {
    const blob = safeDecode(String(href || "") + " " + String(text || "")).toLowerCase();
    if (PATH_KEYS.some(function (key) { return blob.includes(key); })) return true;
    return /\b(contact|about|team|management|leadership|our team|people|staff)\b/i.test(blob);
  }

  function selectSubpages(baseUrl, html) {
    const found = [];
    const seen = new Set();
    let base;
    try {
      base = new URL(baseUrl);
    } catch (err) {
      return found;
    }
    seen.add(base.origin + base.pathname.replace(/\/$/, ""));

    function siteApi() {
      if (typeof LeadSite !== "undefined") return LeadSite;
      return null;
    }

    function consider(candidate, requireKeyword, keywordText) {
      if (found.length >= 6) return;
      const site = siteApi();
      if (!site) return;
      const absolute = site.sameSiteUrl(baseUrl, candidate);
      if (!absolute) return;
      if (requireKeyword && !looksRelevant(absolute, keywordText || "")) return;
      let key = absolute;
      try {
        const url = new URL(absolute);
        key = url.origin + url.pathname.replace(/\/$/, "");
      } catch (err) {
        return;
      }
      if (seen.has(key)) return;
      seen.add(key);
      found.push(absolute.split("#")[0]);
    }

    const anchorRe = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]{0,180}?)<\/a>/gi;
    let match;
    const source = String(html || "");
    while ((match = anchorRe.exec(source))) {
      consider(decodeEntities(match[1]), true, stripTags(match[2]));
    }
    GUESSED_PATHS.forEach(function (path) {
      consider(path, false, "");
    });
    return found.slice(0, 6);
  }

  function applyWebsiteResult(lead, result) {
    const source = result || {};
    const socials = {
      linkedin: "",
      instagram: "",
      facebook: "",
      whatsapp: ""
    };
    Object.keys(socials).forEach(function (key) {
      if (lead.socials && lead.socials[key]) socials[key] = lead.socials[key];
      if (source.socials && source.socials[key]) socials[key] = source.socials[key];
    });
    lead.socials = socials;
    if (!source.websiteChecked) return lead;
    lead.website_checked = true;
    lead.content_checked = !!source.contentChecked;
    lead.site_status = source.siteStatus || "";
    lead.site_ms = source.siteMs == null ? null : source.siteMs;
    lead.final_url = source.finalUrl || "";
    const parsed = !!source.contentChecked;
    lead.role_emails = parsed ? (source.roleEmails || []) : [];
    lead.person_emails = parsed ? (source.personEmails || []) : [];
    lead.email_guess = parsed ? (source.emailGuess || "") : "";
    lead.email_guess_status = parsed ? (source.emailGuessStatus || "") : "";
    lead.email_guess_name = parsed ? (source.emailGuessName || "") : "";
    lead.email_guess_title = parsed ? (source.emailGuessTitle || "") : "";
    lead.has_contact_form = parsed ? !!source.hasContactForm : null;
    lead.website_has_booking = parsed ? !!source.hasBookingLink : null;
    const verified = lead.role_emails.concat(lead.person_emails.map(function (person) {
      return person.email;
    }));
    lead.email = verified.length ? verified.join(", ") : "-";
    return lead;
  }

  return {
    classifyEmail: classifyEmail,
    isValidBusinessEmail: isValidBusinessEmail,
    extractFromHtml: extractFromHtml,
    extractSocials: extractSocials,
    hasContactForm: hasContactForm,
    hasBookingLink: hasBookingLink,
    findOwner: findOwner,
    buildUnverifiedGuess: buildUnverifiedGuess,
    mergeExtractions: mergeExtractions,
    selectSubpages: selectSubpages,
    latinFirstName: latinFirstName,
    emptySocials: emptySocials,
    applyWebsiteResult: applyWebsiteResult,
    MAX_SUBPAGES: 6
  };
});
