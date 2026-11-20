let cancelled = false;
let running = false;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function safeHref(url) {
  const value = String(url || "").trim();
  return /^https?:\/\//i.test(value) ? value : "";
}

function showNotice(message, kind) {
  const host = document.getElementById("notice");
  host.replaceChildren();
  if (!message) return;
  host.appendChild(el("div", "notice" + (kind ? " " + kind : ""), message));
}

function setProgress(current, total, label) {
  const wrap = document.getElementById("progress");
  const bar = document.getElementById("progressBar");
  const text = document.getElementById("progress-label");
  if (!total || cancelled) {
    wrap.hidden = true;
    bar.style.width = "0%";
    return;
  }
  wrap.hidden = false;
  const percent = Math.round((current / total) * 100);
  bar.style.width = percent + "%";
  text.textContent = (label || "Working") + " · " + current + " of " + total;
  if (current >= total) {
    setTimeout(function () {
      if (!running) wrap.hidden = true;
    }, 600);
  }
}

function ensurePhone(lead) {
  if (lead.phone_e164) return lead;
  const raw = lead.phone_raw || (lead.phone && lead.phone !== "-" ? lead.phone : "");
  if (!raw) return lead;
  const norm = LeadPhone.normalizePhone(raw, {
    countryHint: lead.country_hint || "",
    address: lead.address || "",
    searchText: lead.address || ""
  });
  lead.phone_raw = lead.phone_raw || raw;
  if (!norm.e164) return lead;
  lead.phone_e164 = norm.e164;
  lead.phone_type = norm.type || "";
  lead.phone_country = norm.countryLabel || "";
  lead.phone_country_code = norm.country || "";
  lead.phone = norm.e164;
  return lead;
}

function applyProfile(lead, data) {
  lead.place_checked = true;
  if (data.website && (!lead.website || lead.website === "-")) {
    const owned = LeadSite.ownedWebsite(data.website);
    const kind = LeadSite.socialKindFromUrl(data.website);
    if (owned) lead.website = owned;
    else if (kind) {
      lead.socials = Object.assign({ linkedin: "", instagram: "", facebook: "", whatsapp: "" }, lead.socials);
      lead.socials[kind] = LeadSite.canonicalWebsite(data.website);
    }
  }
  if (data.phone && !lead.phone_e164) {
    lead.phone_raw = data.phone;
    lead.phone = data.phone;
    lead.phone_e164 = "";
  }
  if (data.address) lead.address = data.address;
  if (data.category && !lead.category) lead.category = data.category;
  if (data.rating) lead.rating = data.rating;
  if (data.reviewCount !== "" && data.reviewCount != null && !Number.isNaN(Number(data.reviewCount))) {
    lead.review_count = data.reviewCount;
  }
  if (data.hoursChecked) {
    lead.hours_checked = true;
    lead.hours = data.hours || "";
  }
  if (data.bookingChecked) {
    lead.booking_checked = true;
    lead.has_booking = data.hasBooking ? true : lead.has_booking === true;
  }
  if (data.reviewsChecked) {
    lead.reviews_checked = true;
    lead.owner_replies = data.ownerReplies;
  }
  const hint = LeadPhone.inferCountry({
    countryHint: lead.country_hint || "",
    address: lead.address || ""
  });
  if (hint) lead.country_hint = hint;
  ensurePhone(lead);
}

function phoneTypeLabel(value) {
  if (value === "mobile") return "Mobile";
  if (value === "landline") return "Landline";
  return "";
}

function formatPeople(people) {
  return (people || []).map(function (person) {
    const who = [person.name, person.title].filter(Boolean).join(", ");
    return who ? who + " <" + person.email + ">" : person.email;
  }).join("; ");
}

function formatSocials(socials) {
  const pairs = [
    ["linkedin", "LinkedIn"],
    ["instagram", "Instagram"],
    ["facebook", "Facebook"],
    ["whatsapp", "WhatsApp"]
  ];
  return pairs
    .filter(function (pair) { return socials && socials[pair[0]]; })
    .map(function (pair) { return pair[1] + ": " + socials[pair[0]]; })
    .join("; ");
}

function scoreBand(score) {
  if (score >= 75) return "top";
  if (score >= 50) return "high";
  if (score >= 25) return "mid";
  return "low";
}

function rankedLeads(leads) {
  return leads.map(function (lead, index) {
    ensurePhone(lead);
    return { lead: lead, index: index, assessment: LeadScoring.computeAssessment(lead) };
  }).sort(function (a, b) {
    return b.assessment.score - a.assessment.score || a.index - b.index;
  });
}

function renderTable(leads) {
  const section = document.getElementById("leadsSection");
  section.hidden = false;
  section.replaceChildren();
  if (!leads.length) {
    section.appendChild(el("div", "empty", "No listings yet. Run a search, scroll the map results, then choose Done."));
    return;
  }

  const rows = rankedLeads(leads);
  const head = el("div", "results-head");
  head.appendChild(el("h2", "", rows.length + (rows.length === 1 ? " business" : " businesses")));
  head.appendChild(el("p", "", "Sorted by opportunity score. A higher score means more gaps in the public listing."));
  section.appendChild(head);

  const wrap = el("div", "table-wrap");
  const table = el("table");
  const thead = el("thead");
  const headerRow = el("tr");
  ["Business", "Phone", "Type", "Country", "Role emails", "People", "Unverified guess", "Socials", "Weak points", "Score"].forEach(function (label) {
    headerRow.appendChild(el("th", "", label));
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);
  const tbody = el("tbody");

  rows.forEach(function (row) {
    const lead = row.lead;
    const tr = el("tr");

    const business = el("td");
    business.appendChild(el("div", "biz-name", lead.name || "—"));
    const meta = [lead.category, lead.rating ? lead.rating + "★" : "", lead.review_count !== "" && lead.review_count != null ? lead.review_count + " reviews" : ""].filter(Boolean).join(" · ");
    if (meta) business.appendChild(el("div", "biz-meta", meta));
    const links = el("div", "biz-meta");
    const website = safeHref(lead.website);
    const profile = safeHref(lead.profile);
    if (website) {
      const link = el("a", "", "Website");
      link.href = website;
      link.target = "_blank";
      link.rel = "noreferrer";
      links.appendChild(link);
    }
    if (profile) {
      if (website) links.appendChild(document.createTextNode(" · "));
      const link = el("a", "", "Map");
      link.href = profile;
      link.target = "_blank";
      link.rel = "noreferrer";
      links.appendChild(link);
    }
    if (links.childNodes.length) business.appendChild(links);
    tr.appendChild(business);

    tr.appendChild(el("td", "", lead.phone_e164 || (lead.phone && lead.phone !== "-" ? lead.phone : "—")));
    tr.appendChild(el("td", "", phoneTypeLabel(lead.phone_type) || "—"));
    tr.appendChild(el("td", "", lead.phone_country || "—"));

    const roles = el("td", "", (lead.role_emails || []).join(", ") || "—");
    tr.appendChild(roles);

    const people = el("td");
    if (lead.person_emails && lead.person_emails.length) {
      lead.person_emails.forEach(function (person) {
        const block = el("div", "person");
        if (person.name) block.appendChild(el("div", "person-name", person.name));
        if (person.title) block.appendChild(el("div", "person-title", person.title));
        block.appendChild(el("div", "person-email", person.email));
        people.appendChild(block);
      });
    } else {
      people.textContent = "—";
    }
    tr.appendChild(people);

    const guess = el("td");
    if (lead.email_guess) {
      guess.appendChild(el("div", "", lead.email_guess));
      if (lead.email_guess_name) guess.appendChild(el("div", "quiet", [lead.email_guess_name, lead.email_guess_title].filter(Boolean).join(", ")));
      guess.appendChild(el("span", "tag", "unverified"));
    } else {
      guess.textContent = "—";
    }
    tr.appendChild(guess);

    const socials = el("td");
    const socialPairs = [
      ["linkedin", "LinkedIn"],
      ["instagram", "Instagram"],
      ["facebook", "Facebook"],
      ["whatsapp", "WhatsApp"]
    ];
    let socialCount = 0;
    socialPairs.forEach(function (pair) {
      const href = safeHref(lead.socials && lead.socials[pair[0]]);
      if (!href) return;
      if (socialCount) socials.appendChild(document.createTextNode(" "));
      const link = el("a", "", pair[1]);
      link.href = href;
      link.target = "_blank";
      link.rel = "noreferrer";
      socials.appendChild(link);
      socialCount += 1;
    });
    if (!socialCount) socials.textContent = "—";
    tr.appendChild(socials);

    const weak = el("td");
    if (row.assessment.weakPoints.length) {
      row.assessment.weakPoints.forEach(function (point) {
        weak.appendChild(el("span", "chip", point));
      });
    } else {
      weak.textContent = "—";
    }
    tr.appendChild(weak);

    const score = el("td");
    const badge = el("span", "score", String(row.assessment.score));
    badge.dataset.band = scoreBand(row.assessment.score);
    score.appendChild(badge);
    tr.appendChild(score);
    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  wrap.appendChild(table);
  section.appendChild(wrap);

  const actions = el("div", "actions");
  const enrichBtn = el("button", "", "Fill missing details");
  enrichBtn.type = "button";
  const emailBtn = el("button", "", "Collect contact details");
  emailBtn.type = "button";
  const downloadBtn = el("button", "", "Download CSV");
  downloadBtn.type = "button";
  actions.append(enrichBtn, emailBtn, downloadBtn);
  section.appendChild(actions);

  enrichBtn.addEventListener("click", function () { enrichMissing(leads, enrichBtn); });
  emailBtn.addEventListener("click", function () { collectContacts(leads, emailBtn); });
  downloadBtn.addEventListener("click", function () { exportCSV(rankedLeads(leads)); });
}

function loadLeads() {
  chrome.storage.local.get("leads", function (data) {
    renderTable(data.leads || []);
  });
}

function saveLeads(leads) {
  return new Promise(function (resolve) {
    chrome.storage.local.set({ leads: leads }, resolve);
  });
}

function messageBackground(payload) {
  return new Promise(function (resolve) {
    chrome.runtime.sendMessage(payload, function (response) {
      if (chrome.runtime.lastError) resolve(null);
      else resolve(response || null);
    });
  });
}

async function enrichMissing(leads, button) {
  if (running) return;
  const targets = leads.filter(function (lead) {
    return lead.profile && /google\.[^/]+\/maps/.test(lead.profile) && !lead.place_checked;
  });
  if (!targets.length) {
    showNotice("Place pages were already checked for these listings.", "warn");
    return;
  }
  if (!confirm("This opens each place page once to read the phone, website, hours, and reviews. Continue?")) return;
  cancelled = false;
  running = true;
  button.disabled = true;
  showNotice("Reading place pages.", "");
  let updated = 0;
  for (let i = 0; i < targets.length; i++) {
    if (cancelled) break;
    const lead = targets[i];
    setProgress(i, targets.length, "Reading place pages");
    try {
      await openProfile(lead);
      updated += 1;
    } catch (err) {
      lead.place_checked = true;
    }
    await saveLeads(leads);
    await sleep(1200);
  }
  setProgress(targets.length, targets.length, "Reading place pages");
  running = false;
  button.disabled = false;
  renderTable(leads);
  showNotice("Place pages checked for " + updated + " of " + targets.length + " listings.", updated ? "good" : "warn");
}

function openProfile(lead) {
  return new Promise(function (resolve, reject) {
    const timer = setTimeout(function () {
      cleanup();
      reject(new Error("Timed out"));
    }, 30000);
    let tabId = null;
    function cleanup() {
      clearTimeout(timer);
      chrome.runtime.onMessage.removeListener(listener);
      if (tabId != null) chrome.tabs.remove(tabId);
    }
    function listener(message, sender) {
      if (!message || message.action !== "profileDataExtracted") return;
      if (!sender.tab || sender.tab.id !== tabId) return;
      applyProfile(lead, message.data || {});
      cleanup();
      resolve();
    }
    chrome.tabs.create({ url: lead.profile, active: false }, function (tab) {
      if (chrome.runtime.lastError || !tab) {
        cleanup();
        reject(new Error("Could not open the place page"));
        return;
      }
      tabId = tab.id;
      chrome.runtime.onMessage.addListener(listener);
      chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ["lib/phone.js", "profileScraper.js"]
      }, function () {
        if (chrome.runtime.lastError) {
          cleanup();
          reject(new Error(chrome.runtime.lastError.message));
        }
      });
    });
  });
}

async function collectContacts(leads, button) {
  if (running) return;
  const targets = leads.filter(function (lead) {
    return lead.website && lead.website !== "-" && /^https?:\/\//i.test(lead.website) && !lead.website_checked;
  });
  if (!targets.length) {
    showNotice("Owned websites were already checked. Listings with no website are marked in Weak points.", "warn");
    return;
  }
  cancelled = false;
  running = true;
  button.disabled = true;
  let found = 0;
  for (let i = 0; i < targets.length; i++) {
    if (cancelled) break;
    const lead = targets[i];
    setProgress(i, targets.length, "Reading websites");
    const response = await messageBackground({ action: "extractEmails", website: lead.website, leadName: lead.name });
    if (response && response.success) {
      LeadEmail.applyWebsiteResult(lead, response);
      if (!response.websiteChecked) lead.website_checked = true;
      if ((lead.role_emails && lead.role_emails.length) || (lead.person_emails && lead.person_emails.length)) found += 1;
    } else {
      lead.website_checked = true;
      lead.site_status = "unreachable";
    }
    await saveLeads(leads);
  }
  setProgress(targets.length, targets.length, "Reading websites");
  running = false;
  button.disabled = false;
  renderTable(leads);
  showNotice("Checked " + targets.length + " websites. Verified emails on " + found + ".", found ? "good" : "warn");
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return '"' + text.replace(/"/g, '""') + '"';
}

function exportCSV(rows) {
  const header = [
    "Name", "Category", "Phone E.164", "Phone type", "Country", "Phone as captured",
    "Website", "Role emails", "Person emails", "Unverified email guess", "Guess status",
    "Socials", "Rating", "Review count", "Hours", "Weak points", "Opportunity score",
    "Profile", "Address"
  ];
  const lines = [header.map(csvCell).join(",")];
  rows.forEach(function (row) {
    const lead = row.lead;
    const values = [
      lead.name || "",
      lead.category || "",
      lead.phone_e164 || "",
      phoneTypeLabel(lead.phone_type),
      lead.phone_country || "",
      lead.phone_raw || "",
      lead.website && lead.website !== "-" ? lead.website : "",
      (lead.role_emails || []).join("; "),
      formatPeople(lead.person_emails),
      lead.email_guess || "",
      lead.email_guess_status || "",
      formatSocials(lead.socials),
      lead.rating || "",
      lead.review_count == null ? "" : lead.review_count,
      lead.hours || "",
      row.assessment.weakPointsText,
      row.assessment.score,
      lead.profile || "",
      lead.address || ""
    ];
    lines.push(values.map(csvCell).join(","));
  });
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "listings_" + new Date().toISOString().slice(0, 10) + ".csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showNotice("Downloaded " + rows.length + " rows.", "good");
}

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

document.addEventListener("DOMContentLoaded", function () {
  chrome.runtime.sendMessage({ action: "registerUITab" });
  loadLeads();

  document.getElementById("search-form").addEventListener("submit", function (event) {
    event.preventDefault();
    const niche = document.getElementById("niche").value.trim();
    const city = document.getElementById("location").value.trim();
    if (!niche || !city) {
      showNotice("Choose a category and a location.", "warn");
      return;
    }
    cancelled = false;
    const query = encodeURIComponent(niche + " in " + city);
    chrome.runtime.sendMessage({
      action: "openMaps",
      url: "https://www.google.com/maps/search/" + query
    });
    showNotice("Map opened. Scroll the results, then choose Done.", "");
  });

  document.getElementById("startOver").addEventListener("click", function () {
    if (!confirm("Clear every listing stored by this extension?")) return;
    cancelled = true;
    running = false;
    chrome.storage.local.clear(function () {
      chrome.runtime.sendMessage({ action: "reset" });
      renderTable([]);
      document.getElementById("niche").value = "";
      document.getElementById("location").value = "";
      setProgress(0, 0);
      showNotice("Cleared.", "good");
    });
  });

  chrome.runtime.onMessage.addListener(function (request) {
    if (!request) return;
    if (request.action === "showSpreadsheet") loadLeads();
    if (request.action === "updateProgress") setProgress(request.current, request.total, "Reading websites");
  });
});
