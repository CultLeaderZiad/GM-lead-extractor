if (globalThis.__profileScrapeStarted) {
  // Already scraped this place page.
} else {
  globalThis.__profileScrapeStarted = true;
  scrapeProfile().catch(function (error) {
    console.error("Profile scrape failed", error);
  });
}

function waitForPageLoad() {
  return new Promise(function (resolve) {
    const done = function () { setTimeout(resolve, 2000); };
    if (document.readyState === "complete") done();
    else window.addEventListener("load", done, { once: true });
  });
}

function asciiDigits(value) {
  if (typeof LeadPhone !== "undefined" && LeadPhone.toAsciiDigits) return LeadPhone.toAsciiDigits(value);
  return String(value || "");
}

function textOf(node) {
  return node ? String(node.innerText || node.textContent || "").trim() : "";
}

function firstMatch(selectors) {
  for (let i = 0; i < selectors.length; i++) {
    const node = document.querySelector(selectors[i]);
    if (node) return node;
  }
  return null;
}

async function scrapeProfile() {
  await waitForPageLoad();

  let website = "";
  const websiteNode = firstMatch([
    "a[data-item-id='authority']",
    "a[aria-label*='Website' i]",
    "a[aria-label*='موقع' i]",
    "a[data-value='Website']"
  ]);
  if (websiteNode && websiteNode.href && !/google\.|gstatic/.test(websiteNode.href)) website = websiteNode.href;

  let phone = "";
  const phoneNode = firstMatch([
    "button[data-item-id*='phone']",
    "a[href^='tel:']",
    "button[aria-label*='phone' i]",
    "button[aria-label*='هاتف' i]"
  ]);
  if (phoneNode) {
    const href = phoneNode.getAttribute("href") || "";
    if (href.indexOf("tel:") === 0) phone = decodeURIComponent(href.replace(/^tel:/i, "")).trim();
    else {
      const label = phoneNode.getAttribute("aria-label") || textOf(phoneNode);
      const match = asciiDigits(label).match(/[+\d][\d\s().-]{6,}/);
      if (match) phone = match[0].trim();
    }
  }

  let address = "";
  const addressNode = firstMatch([
    "button[data-item-id='address']",
    "[data-item-id*='address']",
    "button[aria-label*='Address' i]"
  ]);
  if (addressNode) address = (addressNode.getAttribute("aria-label") || textOf(addressNode)).replace(/^Address:\s*/i, "").trim();

  let category = "";
  const categoryNode = document.querySelector("button[jsaction*='category']");
  if (categoryNode) category = textOf(categoryNode).split("·")[0].trim();

  let rating = "";
  const ratingNode = document.querySelector("[role='img'][aria-label*='star' i], [role='img'][aria-label*='نجوم']");
  if (ratingNode) {
    const match = asciiDigits(ratingNode.getAttribute("aria-label") || "").match(/\d+(?:[.,]\d+)?/);
    if (match) rating = match[0].replace(",", ".");
  }

  let reviewCount = "";
  const reviewSource = asciiDigits(document.body ? document.body.innerText.slice(0, 8000) : "");
  const reviewMatch = reviewSource.match(/(\d[\d,\s]*)\s*(reviews|review|مراجعة|مراجعات)/i);
  if (reviewMatch) reviewCount = String(parseInt(reviewMatch[1].replace(/[^\d]/g, ""), 10));

  let hours = "";
  const labelled = Array.from(document.querySelectorAll("[aria-label]"));
  for (let i = 0; i < labelled.length; i++) {
    const label = labelled[i].getAttribute("aria-label") || "";
    if (/(monday|tuesday|wednesday|thursday|friday|saturday|sunday|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت|الأحد)/i.test(label) && /(am|pm|:\d|open|closed|مفتوح|مغلق)/i.test(label)) {
      hours = label.trim().slice(0, 300);
      break;
    }
  }
  if (!hours) {
    const brief = (document.body.innerText || "").match(/(Open 24 hours|Open now|Closed now|Closes [^\n]+|Opens [^\n]+|مفتوح|مغلق)/i);
    if (brief) hours = brief[0].trim();
  }

  const pageReady = !!document.querySelector("h1");
  let hasBooking = false;
  const actions = document.querySelectorAll("a, button");
  for (let i = 0; i < actions.length; i++) {
    const label = ((actions[i].getAttribute("aria-label") || "") + " " + textOf(actions[i])).slice(0, 200);
    if (/\b(book online|book now|reserve|appointment|schedule)\b|حجز موعد|احجز/i.test(label)) {
      hasBooking = true;
      break;
    }
  }

  const reviewBlocks = document.querySelectorAll("[data-review-id], .jftiEf");
  let reviewsChecked = false;
  let ownerReplies = null;
  if (reviewBlocks.length) {
    reviewsChecked = true;
    const blob = Array.from(reviewBlocks).map(textOf).join("\n");
    ownerReplies = /response from the owner|response from the proprietor|رد من المالك|ردّ من المالك|رد من صاحب/i.test(blob);
  }

  const socials = { linkedin: "", instagram: "", facebook: "", whatsapp: "", tiktok: "", snapchat: "", x: "", youtube: "" };
  document.querySelectorAll("a[href]").forEach(function (node) {
    const href = node.href || "";
    if (!href || /google\.|gstatic/i.test(href)) return;
    if (typeof LeadSite !== "undefined" && LeadSite.socialKindFromUrl) {
      const kind = LeadSite.socialKindFromUrl(href);
      if (kind && !socials[kind]) socials[kind] = href;
    }
  });
  const body = document.body ? document.body.innerText : "";
  const unclaimed = /claim this business|المطالبة بهذا النشاط|اطلب ملكية/i.test(body);
  const plus = (body.match(/[23456789C][23456789CFGHJMPQRVWX]{7}\+[23456789CFGHJMPQRVWX]{2,3}/) || [])[0] || "";
  let ownerName = "";
  const reply = body.match(/response from the owner[^.\n]{0,120}/i) || body.match(/رد من المالك[^.\n]{0,120}/);
  if (reply) {
    const skip = /^(response|from|the|owner|reply)$/i;
    const words = (reply[0].match(/\b[A-Z][a-z]+\b/g) || []).filter(function (word) { return !skip.test(word); });
    if (words.length) ownerName = words.slice(0, 3).join(" ");
  }
  const ask = body.match(/ask for\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  if (!ownerName && ask) ownerName = ask[1];
  const photoMatch = body.match(/(\d[\d,]*)\s+photos?/i);
  const ref = location.href.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) || location.href.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);

  chrome.runtime.sendMessage({
    action: "profileDataExtracted",
    data: {
      website: website || null,
      phone: phone || null,
      address: address || null,
      category: category || null,
      rating: rating || null,
      reviewCount: reviewCount,
      hours: hours,
      hoursChecked: pageReady,
      hasBooking: hasBooking,
      bookingChecked: pageReady,
      ownerReplies: ownerReplies,
      reviewsChecked: reviewsChecked,
      socials: socials,
      unclaimed: unclaimed,
      plusCode: plus,
      ownerName: ownerName,
      photoCount: photoMatch ? photoMatch[1].replace(/,/g, "") : "",
      lat: ref ? Number(ref[1]) : null,
      lng: ref ? Number(ref[2]) : null,
      url: window.location.href
    }
  });
}
