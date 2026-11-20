(function () {
if (globalThis.__listingsCollectorStarted) return;
globalThis.__listingsCollectorStarted = true;

const LEAD_LIMIT = 500;

function startCollector() {
  injectOverlay();
  waitForFeed().then(function () {
    const currentQuery = extractSearchQuery();
    const lastQuery = localStorage.getItem("lastSearchQuery");
    if (currentQuery && currentQuery !== lastQuery) {
      localStorage.removeItem("leads");
      localStorage.setItem("lastSearchQuery", currentQuery);
      updateLeadCount(0);
      scrapeLeads(false);
    } else {
      scrapeLeads(true);
      const existing = readLeads();
      updateLeadCount(existing.length);
    }
    startObservingFeed();
    watchQueryChanges(currentQuery);
  });
}

function extractSearchQuery() {
  try {
    const match = window.location.href.match(/\/maps\/search\/([^/@?]+)/);
    if (match && match[1]) return decodeURIComponent(match[1].replace(/\+/g, " "));
  } catch (err) {
    return "";
  }
  return "";
}

function countryHint() {
  if (typeof LeadPhone === "undefined") return "";
  return LeadPhone.inferCountry({
    url: window.location.href,
    searchText: extractSearchQuery()
  });
}

function readLeads() {
  try {
    const parsed = JSON.parse(localStorage.getItem("leads") || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function injectOverlay() {
  if (document.getElementById("lead-overlay-ui")) return;
  const overlay = document.createElement("div");
  overlay.id = "lead-overlay-ui";
  overlay.style.cssText = "position:fixed;top:16px;right:16px;z-index:999999;width:280px;background:#fff;color:#1c2430;border:1px solid #d9dee7;border-radius:12px;box-shadow:0 8px 24px rgba(22,32,48,.12);font-family:Segoe UI,Helvetica,Arial,sans-serif;padding:14px 14px 12px;";
  overlay.innerHTML = ""
    + "<div style='font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#5c6778;'>Listings collected</div>"
    + "<div id='lead-count' style='font-size:28px;font-weight:650;line-height:1.2;margin:2px 0 6px;'>0</div>"
    + "<div id='search-query' style='font-size:12px;color:#5c6778;min-height:16px;margin-bottom:10px;'></div>"
    + "<div id='limit-note' style='display:none;font-size:12px;color:#8a4b08;margin-bottom:8px;'>500 listing limit reached</div>"
    + "<div style='display:flex;gap:8px;'>"
    + "<button id='start-over-btn' type='button' style='flex:1;height:34px;border-radius:8px;border:1px solid #d9dee7;background:#fff;cursor:pointer;'>Start over</button>"
    + "<button id='done-btn' type='button' style='flex:1;height:34px;border-radius:8px;border:0;background:#1f4b6e;color:#fff;cursor:pointer;'>Done</button>"
    + "</div>"
    + "<div style='margin-top:8px;font-size:11px;color:#7b8798;text-align:center;'>Scroll the results to collect more</div>";
  document.body.appendChild(overlay);
  setQueryLabel();
  document.getElementById("start-over-btn").addEventListener("click", function () {
    if (!confirm("Clear the listings collected on this map?")) return;
    localStorage.removeItem("leads");
    localStorage.removeItem("lastSearchQuery");
    updateLeadCount(0);
  });
  document.getElementById("done-btn").addEventListener("click", function () {
    const leads = readLeads();
    chrome.storage.local.set({ leads: leads }, function () {
      chrome.runtime.sendMessage({ action: "doneCollecting" });
    });
  });
}

function setQueryLabel() {
  const el = document.getElementById("search-query");
  if (!el) return;
  const query = extractSearchQuery();
  el.textContent = query ? query : "";
}

function updateLeadCount(count) {
  const el = document.getElementById("lead-count");
  if (el) el.textContent = String(count);
  const note = document.getElementById("limit-note");
  if (note) note.style.display = count >= LEAD_LIMIT ? "block" : "none";
}

function waitForFeed() {
  return new Promise(function (resolve) {
    let attempts = 0;
    const check = function () {
      if (document.querySelector('[role="feed"]') || attempts++ > 20) resolve();
      else setTimeout(check, 500);
    };
    check();
  });
}

function textContent(el) {
  return el ? String(el.innerText || el.textContent || "").trim() : "";
}

function parseReviewCount(text) {
  const ascii = (typeof LeadPhone !== "undefined" ? LeadPhone.toAsciiDigits(text) : String(text || ""));
  const match = ascii.match(/(\d[\d,\s]*)\s*(reviews|review|مراجعة|مراجعات)/i);
  if (!match) return "";
  const count = parseInt(match[1].replace(/[^\d]/g, ""), 10);
  return Number.isFinite(count) ? String(count) : "";
}

function cardHours(text) {
  const match = text.match(/(open 24 hours|open now|closed now|closes [^·\n]+|opens [^·\n]+|مفتوح|مغلق)/i);
  return match ? match[0].trim() : "";
}

function cardBooking(card) {
  const nodes = card.querySelectorAll("a, button");
  for (let i = 0; i < nodes.length; i++) {
    const label = ((nodes[i].getAttribute("aria-label") || "") + " " + textContent(nodes[i])).slice(0, 180);
    if (/\b(book|reserve|appointment)\b|حجز|موعد/i.test(label)) return true;
  }
  return false;
}

function cardPhone(card) {
  const buttons = card.querySelectorAll("button[aria-label], a[href^='tel:']");
  for (let i = 0; i < buttons.length; i++) {
    const href = buttons[i].getAttribute("href") || "";
    if (href.indexOf("tel:") === 0) return href.replace(/^tel:/i, "").trim();
    const label = buttons[i].getAttribute("aria-label") || "";
    if (/phone|call|هاتف|اتصال/i.test(label)) {
      const match = label.match(/[+\d][\d\s().-]{6,}/);
      if (match) return match[0].trim();
    }
  }
  const spans = card.querySelectorAll("span");
  for (let i = 0; i < spans.length; i++) {
    const text = textContent(spans[i]);
    const match = text.match(/[+\d][\d\s().-]{8,}/);
    if (match && match[0].replace(/\D/g, "").length >= 8) return match[0].trim();
  }
  return "";
}

function cardWebsite(card) {
  const preferred = card.querySelector("a[aria-label*='Website' i], a[data-tooltip*='Website' i], a[aria-label*='موقع' i]");
  const nodes = Array.from(card.querySelectorAll("a[href^='http']"));
  const ordered = preferred ? [preferred].concat(nodes.filter(function (node) { return node !== preferred; })) : nodes;
  for (let i = 0; i < ordered.length; i++) {
    let href = ordered[i].href || "";
    if (typeof LeadSite !== "undefined") href = LeadSite.unwrapMapsUrl(href);
    if (!href || /google\.|gstatic|goo\.gl/i.test(href)) continue;
    if (typeof LeadSite !== "undefined") {
      const owned = LeadSite.ownedWebsite(href);
      if (owned) return owned;
      const kind = LeadSite.socialKindFromUrl(href);
      if (kind) return { social: kind, url: LeadSite.canonicalWebsite(href) };
    } else {
      return href;
    }
  }
  return "";
}

function blankLead() {
  return {
    name: "",
    profile: "",
    phone: "-",
    phone_raw: "",
    phone_e164: "",
    phone_type: "",
    phone_country: "",
    phone_country_code: "",
    website: "-",
    category: "",
    rating: "",
    review_count: "",
    hours: "",
    hours_checked: false,
    has_booking: null,
    booking_checked: false,
    owner_replies: null,
    reviews_checked: false,
    address: "",
    country_hint: "",
    email: "-",
    role_emails: [],
    person_emails: [],
    email_guess: "",
    email_guess_status: "",
    socials: { linkedin: "", instagram: "", facebook: "", whatsapp: "" },
    has_contact_form: null,
    website_has_booking: null,
    website_checked: false,
    site_status: "",
    site_ms: null,
    final_url: ""
  };
}

function scrapeLeads(merge) {
  const cards = document.querySelectorAll('div[role="article"]');
  const hint = countryHint();
  const scraped = [];
  cards.forEach(function (card) {
    let name = textContent(card.querySelector(".fontHeadlineSmall"));
    if (!name) name = textContent(card.querySelector("div.qBF1Pd")).split("\n")[0].trim();
    if (!name && card.getAttribute("aria-label")) name = card.getAttribute("aria-label").trim();
    const link = card.querySelector("a[href*='/maps/place/']") || card.querySelector("a.hfpxzc");
    const profile = link && link.href ? link.href.split("?")[0] : "";
    if (!name || !profile || name === "Unnamed Business") return;

    const phoneRaw = cardPhone(card);
    let phone = blankLead();
    if (typeof LeadPhone !== "undefined") {
      const norm = LeadPhone.normalizePhone(phoneRaw, { countryHint: hint, searchText: extractSearchQuery(), url: location.href });
      phone = norm;
    }
    const websiteFound = cardWebsite(card);
    const socials = { linkedin: "", instagram: "", facebook: "", whatsapp: "" };
    let website = "-";
    if (websiteFound && typeof websiteFound === "object") socials[websiteFound.social] = websiteFound.url;
    else if (websiteFound) website = websiteFound;

    let category = "";
    const categoryNodes = card.querySelectorAll(".fontBodyMedium");
    for (let i = 0; i < categoryNodes.length; i++) {
      const text = textContent(categoryNodes[i]);
      if (text && !/star|review|مراجع/i.test(text)) {
        category = text.split("·")[0].trim();
        break;
      }
    }
    let rating = "";
    const ratingEl = card.querySelector('[role="img"][aria-label*="star" i], [role="img"][aria-label*="نجوم"]');
    if (ratingEl) {
      const label = ratingEl.getAttribute("aria-label") || "";
      const ascii = typeof LeadPhone !== "undefined" ? LeadPhone.toAsciiDigits(label) : label;
      const match = ascii.match(/\d+(?:[.,]\d+)?/);
      if (match) rating = match[0].replace(",", ".");
    }
    const cardText = textContent(card);
    const hours = cardHours(cardText);
    const booking = cardBooking(card);
    const lead = blankLead();
    lead.name = name;
    lead.profile = profile;
    lead.phone_raw = phoneRaw;
    lead.phone_e164 = phone.e164 || "";
    lead.phone_type = phone.type || "";
    lead.phone_country = phone.countryLabel || "";
    lead.phone_country_code = phone.country || "";
    lead.phone = phone.e164 || phoneRaw || "-";
    lead.website = website || "-";
    lead.socials = socials;
    lead.category = category;
    lead.rating = rating;
    lead.review_count = parseReviewCount(cardText);
    lead.hours = hours;
    lead.hours_checked = !!hours;
    lead.has_booking = booking ? true : null;
    lead.booking_checked = booking;
    lead.country_hint = hint;
    scraped.push(lead);
  });

  let combined = merge ? readLeads() : [];
  scraped.forEach(function (lead) {
    if (combined.length >= LEAD_LIMIT && findExisting(combined, lead) === -1) return;
    const index = findExisting(combined, lead);
    if (index === -1) {
      if (combined.length < LEAD_LIMIT) combined.push(lead);
      return;
    }
    combined[index] = mergeLead(combined[index], lead);
  });
  if (combined.length > LEAD_LIMIT) combined = combined.slice(0, LEAD_LIMIT);
  localStorage.setItem("leads", JSON.stringify(combined));
  localStorage.setItem("lastSearchQuery", extractSearchQuery() || localStorage.getItem("lastSearchQuery") || "");
  updateLeadCount(combined.length);
  chrome.runtime.sendMessage({ type: "leadsUpdated" });
}

function normalizeProfile(url) {
  return String(url || "").split("?")[0].replace(/\/$/, "");
}

function findExisting(list, lead) {
  const profile = normalizeProfile(lead.profile);
  let index = list.findIndex(function (item) { return normalizeProfile(item.profile) === profile && profile; });
  if (index !== -1) return index;
  const name = String(lead.name || "").trim().toLowerCase();
  const phone = String(lead.phone_e164 || "").replace(/\D/g, "");
  if (name && phone) {
    index = list.findIndex(function (item) {
      return String(item.name || "").trim().toLowerCase() === name && String(item.phone_e164 || "").replace(/\D/g, "") === phone;
    });
    if (index !== -1) return index;
  }
  const website = String(lead.website || "");
  if (name && website && website !== "-") {
    index = list.findIndex(function (item) {
      return String(item.name || "").trim().toLowerCase() === name && item.website === website;
    });
    if (index !== -1) return index;
  }
  return -1;
}

function prefer(current, incoming, empty) {
  return empty(current) && !empty(incoming) ? incoming : current;
}

function mergeLead(existing, incoming) {
  const next = Object.assign({}, existing);
  next.name = existing.name || incoming.name;
  next.profile = existing.profile || incoming.profile;
  if (!existing.phone_e164 && incoming.phone_e164) {
    next.phone_e164 = incoming.phone_e164;
    next.phone_type = incoming.phone_type;
    next.phone_country = incoming.phone_country;
    next.phone_country_code = incoming.phone_country_code;
    next.phone = incoming.phone;
    next.phone_raw = incoming.phone_raw || existing.phone_raw;
  } else if ((!existing.phone || existing.phone === "-") && incoming.phone && incoming.phone !== "-") {
    next.phone = incoming.phone;
    next.phone_raw = incoming.phone_raw || existing.phone_raw;
  }
  next.website = prefer(existing.website, incoming.website, function (value) { return !value || value === "-"; });
  next.category = existing.category || incoming.category;
  next.rating = existing.rating || incoming.rating;
  next.review_count = existing.review_count || incoming.review_count;
  if (incoming.hours) {
    next.hours = incoming.hours;
    next.hours_checked = true;
  }
  if (incoming.has_booking === true) {
    next.has_booking = true;
    next.booking_checked = true;
  }
  next.country_hint = existing.country_hint || incoming.country_hint;
  const socials = Object.assign({ linkedin: "", instagram: "", facebook: "", whatsapp: "" }, existing.socials || {});
  Object.keys(socials).forEach(function (key) {
    if (incoming.socials && incoming.socials[key] && !socials[key]) socials[key] = incoming.socials[key];
  });
  next.socials = socials;
  return next;
}

let observing = false;
function startObservingFeed() {
  if (observing) return;
  const feed = document.querySelector('[role="feed"]');
  if (!feed) return;
  observing = true;
  let timer = null;
  let lastCount = 0;
  const observer = new MutationObserver(function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      const count = document.querySelectorAll('div[role="article"]').length;
      if (count && count !== lastCount) {
        lastCount = count;
        scrapeLeads(true);
      }
    }, 1500);
  });
  observer.observe(feed, { childList: true, subtree: true });
}

function watchQueryChanges(initial) {
  let last = initial || extractSearchQuery();
  setInterval(function () {
    const query = extractSearchQuery();
    if (!query || query === last) return;
    last = query;
    localStorage.removeItem("leads");
    localStorage.setItem("lastSearchQuery", query);
    updateLeadCount(0);
    setQueryLabel();
    scrapeLeads(false);
  }, 1000);
}

startCollector();
})();
