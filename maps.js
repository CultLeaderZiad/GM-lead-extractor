(function () {
  if (globalThis.__listingsCollectorStarted) return;
  globalThis.__listingsCollectorStarted = true;

  function limit() {
    return (LeadConfig.get().crawl && LeadConfig.get().crawl.lead_limit) || 500;
  }

  function readLeads() {
    try {
      const parsed = JSON.parse(sessionStorage.getItem("leads") || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function textOf(node) {
    return node ? String(node.innerText || node.textContent || "").trim() : "";
  }

  function queryText() {
    try {
      const match = location.href.match(/\/maps\/search\/([^/@?]+)/);
      return match ? decodeURIComponent(match[1].replace(/\+/g, " ")) : "";
    } catch (err) {
      return "";
    }
  }

  function blank() {
    return {
      name: "", profile: "", phone: "-", phone_raw: "", phone_e164: "", phone_type: "",
      phone_country: "", phone_country_code: "", website: "-", category: "", rating: "",
      review_count: "", hours: "", hours_checked: false, has_booking: null, booking_checked: false,
      owner_replies: null, reviews_checked: false, address: "", country_hint: "", country: "",
      country_source: "", query: "", email: "-", role_emails: [], person_emails: [],
      email_guess: "", email_guess_status: "", socials: { linkedin: "", instagram: "", facebook: "", whatsapp: "", tiktok: "", snapchat: "", x: "", youtube: "" },
      has_contact_form: null, website_has_booking: null, website_checked: false, content_checked: false,
      site_status: "", site_ms: null, final_url: "", status: "new", notes: "", seen_in_queries: [],
      first_seen: new Date().toISOString()
    };
  }

  function cardPhone(card) {
    const nodes = card.querySelectorAll("button[aria-label], a[href^='tel:']");
    for (let i = 0; i < nodes.length; i++) {
      const href = nodes[i].getAttribute("href") || "";
      if (href.indexOf("tel:") === 0) return decodeURIComponent(href.replace(/^tel:/i, "")).trim();
      const label = nodes[i].getAttribute("aria-label") || "";
      if (/phone|call|هاتف|اتصال/i.test(label)) {
        const match = label.match(/[+\d][\d\s().-]{6,}/);
        if (match) return match[0].trim();
      }
    }
    return "";
  }

  function cardWebsite(card) {
    const preferred = card.querySelector("a[aria-label*='Website' i], a[data-tooltip*='Website' i], a[aria-label*='موقع' i]");
    const nodes = Array.from(card.querySelectorAll("a[href]"));
    const ordered = preferred ? [preferred].concat(nodes.filter(function (node) { return node !== preferred; })) : nodes;
    const socials = { linkedin: "", instagram: "", facebook: "", whatsapp: "", tiktok: "", snapchat: "", x: "", youtube: "" };
    let website = "";
    for (let i = 0; i < ordered.length; i++) {
      let href = ordered[i].href || "";
      if (typeof LeadSite !== "undefined") href = LeadSite.unwrapMapsUrl(href);
      if (!href || /google\.|gstatic|goo\.gl/i.test(href)) continue;
      const kind = LeadSite.socialKindFromUrl ? LeadSite.socialKindFromUrl(href) : "";
      if (kind && !socials[kind]) socials[kind] = LeadSite.canonicalWebsite(href);
      else if (!website) {
        const owned = LeadSite.ownedWebsite(href);
        if (owned) website = owned;
      }
    }
    return { website: website, socials: socials };
  }

  function scrapeCards() {
    const query = queryText();
    const previousQuery = sessionStorage.getItem("lastSearchQuery") || "";
    if (query && previousQuery && query !== previousQuery) sessionStorage.setItem("leads", "[]");
    const hint = LeadPhone.inferCountry({ url: location.href, searchText: query });
    const scraped = [];
    document.querySelectorAll('div[role="article"]').forEach(function (card) {
      let name = textOf(card.querySelector(".fontHeadlineSmall")) || textOf(card.querySelector("div.qBF1Pd")).split("\n")[0];
      if (!name && card.getAttribute("aria-label")) name = card.getAttribute("aria-label").trim();
      const link = card.querySelector("a[href*='/maps/place/']") || card.querySelector("a.hfpxzc");
      const profile = link && link.href ? link.href : "";
      if (!name || !profile) return;
      const phoneRaw = cardPhone(card);
      const norm = LeadPhone.normalizePhone(phoneRaw, { countryHint: hint, searchText: query, url: location.href });
      const web = cardWebsite(card);
      const ref = LeadDedupe.parsePlaceRef(profile);
      const cardText = textOf(card);
      const ratingNode = card.querySelector("[role='img'][aria-label*='star' i], [role='img'][aria-label*='نجوم']");
      const ratingMatch = ratingNode ? LeadPhone.toAsciiDigits(ratingNode.getAttribute("aria-label") || "").match(/\d+(?:[.,]\d+)?/) : null;
      const reviewMatch = LeadPhone.toAsciiDigits(cardText).match(/(\d[\d,\s]*)\s*(reviews|review|مراجعة|مراجعات)/i);
      const hoursMatch = cardText.match(/(open 24 hours|open now|closed now|closes [^·\n]+|opens [^·\n]+|مفتوح|مغلق)/i);
      const booking = Array.from(card.querySelectorAll("a, button")).some(function (node) {
        return /\b(book|reserve|appointment)\b|حجز|موعد/i.test((node.getAttribute("aria-label") || "") + " " + textOf(node));
      });
      const lead = blank();
      lead.name = name;
      lead.profile = profile.split("?")[0];
      lead.lat = ref.lat;
      lead.lng = ref.lng;
      lead.phone_raw = phoneRaw;
      lead.phone_e164 = norm.e164 || "";
      lead.phone_type = norm.type || "";
      lead.phone_country = norm.countryLabel || "";
      lead.phone_country_code = norm.country || "";
      lead.phone = norm.e164 || phoneRaw || "-";
      lead.website = web.website || "-";
      lead.socials = web.socials;
      lead.category = (textOf(card.querySelector(".fontBodyMedium")).split("·")[0] || "").trim();
      lead.rating = ratingMatch ? ratingMatch[0].replace(",", ".") : "";
      lead.review_count = reviewMatch ? String(parseInt(reviewMatch[1].replace(/[^\d]/g, ""), 10)) : "";
      lead.hours = hoursMatch ? hoursMatch[0].trim() : "";
      lead.hours_checked = !!hoursMatch;
      lead.has_booking = booking ? true : null;
      lead.booking_checked = booking;
      lead.country_hint = hint;
      lead.query = query;
      lead.seen_in_queries = query ? [query] : [];
      const country = LeadPhone.resolveCountry(lead);
      lead.country = country.label || "";
      lead.country_source = country.source || "";
      scraped.push(lead);
    });
    const combined = LeadDedupe.cluster(readLeads().concat(scraped)).slice(0, limit());
    sessionStorage.setItem("leads", JSON.stringify(combined));
    sessionStorage.setItem("lastSearchQuery", query);
    updateCount(combined.length);
  }

  function updateCount(count) {
    const el = document.getElementById("lead-count");
    if (el) el.textContent = String(count);
    const note = document.getElementById("limit-note");
    if (note) note.style.display = count >= limit() ? "block" : "none";
  }

  function overlay() {
    if (document.getElementById("lead-overlay-ui")) return;
    const box = document.createElement("div");
    box.id = "lead-overlay-ui";
    box.style.cssText = "position:fixed;top:16px;right:16px;z-index:999999;width:280px;background:#fff;color:#1c2430;border:1px solid #d9dee7;border-radius:12px;box-shadow:0 8px 24px rgba(22,32,48,.12);font-family:Segoe UI,Helvetica,Arial,sans-serif;padding:14px;";
    box.innerHTML = "<div style='font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#5c6778;'>Listings collected</div><div id='lead-count' style='font-size:28px;font-weight:650;'>0</div><div id='search-query' style='font-size:12px;color:#5c6778;margin-bottom:8px;'></div><div id='limit-note' style='display:none;font-size:12px;color:#8a4b08;margin-bottom:8px;'>Listing limit reached</div><div style='display:flex;gap:8px;flex-wrap:wrap;'><button id='scroll-btn' type='button' style='flex:1;height:34px;border-radius:8px;border:1px solid #d9dee7;background:#fff;'>Scroll</button><button id='start-over-btn' type='button' style='flex:1;height:34px;border-radius:8px;border:1px solid #d9dee7;background:#fff;'>Start over</button><button id='done-btn' type='button' style='flex:1 1 100%;height:34px;border:0;border-radius:8px;background:#1f4b6e;color:#fff;'>Done</button></div>";
    document.body.appendChild(box);
    const label = document.getElementById("search-query");
    if (label) label.textContent = queryText();
    document.getElementById("start-over-btn").onclick = function () {
      if (!confirm("Clear the listings collected on this map?")) return;
      sessionStorage.removeItem("leads");
      updateCount(0);
    };
    document.getElementById("done-btn").onclick = function () {
      const leads = readLeads();
      chrome.storage.local.set({ incoming_batch: leads }, function () {
        chrome.runtime.sendMessage({ action: "doneCollecting" });
      });
    };
    document.getElementById("scroll-btn").onclick = function () { autoScroll(); };
    updateCount(readLeads().length);
  }

  function autoScroll() {
    const feed = document.querySelector('[role="feed"]');
    if (!feed) return;
    let stable = 0;
    let last = 0;
    const timer = setInterval(function () {
      feed.scrollTop = feed.scrollHeight;
      const count = document.querySelectorAll('div[role="article"]').length;
      if (count === last) stable += 1;
      else stable = 0;
      last = count;
      scrapeCards();
      const ended = /reached the end of the list|نهاية القائمة|لقد وصلت إلى نهاية/i.test(feed.innerText || "");
      if (stable >= 4 || ended || readLeads().length >= limit()) clearInterval(timer);
    }, 1200);
  }

  function boot() {
    overlay();
    const wait = setInterval(function () {
      if (document.querySelector('[role="feed"]') || document.querySelector('div[role="article"]')) {
        clearInterval(wait);
        scrapeCards();
        const feed = document.querySelector('[role="feed"]');
        if (!feed) return;
        let timer = null;
        new MutationObserver(function () {
          clearTimeout(timer);
          timer = setTimeout(scrapeCards, 1200);
        }).observe(feed, { childList: true, subtree: true });
        if (LeadConfig.get().crawl.auto_scroll) autoScroll();
      }
    }, 500);
  }

  chrome.storage.local.get("lead_settings", function (stored) {
    LeadConfig.setOverlay((stored && stored.lead_settings) || {});
    boot();
  });
})();
