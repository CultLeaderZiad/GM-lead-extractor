let paused = false;
let running = false;
let callSheet = false;
let selectedNiche = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function showNotice(message) {
  const host = document.getElementById("notice");
  host.replaceChildren();
  if (message) host.appendChild(el("div", "notice", message));
}

function groups() {
  const config = LeadConfig.get();
  const disabled = new Set(config.disabled_niche_ids || []);
  const list = config.niches.groups.map(function (group) {
    return { id: group.id, label_en: group.label_en, label_ar: group.label_ar, niches: group.niches.filter(function (item) { return !disabled.has(item.id); }) };
  }).filter(function (group) { return group.niches.length; });
  if ((config.custom_niches || []).length) list.push({ id: "custom", label_en: "Custom", label_ar: "", niches: config.custom_niches });
  return list;
}

function renderNicheResults(query) {
  const host = document.getElementById("niche-results");
  host.replaceChildren();
  const needle = query.trim().toLowerCase();
  if (!needle) { host.hidden = true; return; }
  let shown = 0;
  groups().forEach(function (group) {
    const hits = group.niches.filter(function (item) {
      const blob = [item.label_en, item.label_ar].concat(item.search_terms_en || [], item.search_terms_ar || []).join(" ").toLowerCase();
      return blob.indexOf(needle) !== -1;
    });
    if (!hits.length || shown > 40) return;
    host.appendChild(el("div", "group-label", group.label_en));
    hits.slice(0, 8).forEach(function (item) {
      shown += 1;
      const button = el("button", "", "");
      button.type = "button";
      button.append(item.label_en);
      if (item.hot) button.append(el("span", "hot", " hot"));
      if (item.label_ar) button.append(el("span", "quiet", " " + item.label_ar));
      button.onclick = function () {
        selectedNiche = item;
        document.getElementById("niche-search").value = item.label_en;
        host.hidden = true;
      };
      host.appendChild(button);
    });
  });
  host.hidden = shown === 0;
}

function searchTerms(niche, language) {
  const en = (niche && niche.search_terms_en && niche.search_terms_en[0]) || document.getElementById("niche-search").value.trim();
  const ar = (niche && niche.search_terms_ar && niche.search_terms_ar[0]) || "";
  if (language === "ar") return [ar || en];
  if (language === "both") return [en, ar].filter(Boolean).filter(function (term, index, list) { return list.indexOf(term) === index; });
  return [en];
}

function typeLabel(value) {
  return { mobile: "Mobile", landline: "Landline", toll_free: "Toll-free", unified: "Unified" }[value] || "";
}

function hasSocial(lead) {
  const socials = lead.socials || {};
  return Object.keys(socials).some(function (key) { return socials[key]; });
}

function prepare(lead) {
  const norm = LeadPhone.normalizePhone(lead.phone_raw || lead.phone || "", {
    countryHint: lead.country_hint || "",
    address: lead.address || "",
    searchText: lead.query || lead.search_text || ""
  });
  if (norm.e164) {
    lead.phone_e164 = norm.e164;
    lead.phone_type = norm.type || lead.phone_type || "";
    lead.phone_country = norm.countryLabel || "";
    lead.phone_country_code = norm.country || "";
    lead.phone = norm.e164;
  }
  const country = LeadPhone.resolveCountry(lead);
  if (country.label) {
    lead.country = country.label;
    lead.country_source = lead.phone_country_code ? "phone" : country.source;
  }
  const assessment = LeadScoring.computeAssessment(lead);
  lead.primary_gap = assessment.primaryGap;
  lead.offer_hint = assessment.offerHint;
  lead.gap_evidence = assessment.weakPointsText;
  lead.gap_page_url = (lead.final_url || lead.website || lead.profile || "").replace(/^-$/, "");
  lead.missing = LeadReasons.explain(lead);
  return { lead: lead, assessment: assessment };
}

function benchmarks(leads) {
  const counts = leads.map(function (lead) { return LeadScoring.parseCount(lead.review_count); }).filter(function (value) { return value != null; }).sort(function (a, b) { return b - a; }).slice(0, 10);
  if (!counts.length) return;
  const median = counts[Math.floor((counts.length - 1) / 2)];
  leads.forEach(function (lead) {
    const count = LeadScoring.parseCount(lead.review_count);
    if (count != null) lead.reviews_vs_top10_median = count - median;
  });
}

function report(leads) {
  const total = leads.length || 1;
  function pct(pred) { return Math.round(100 * leads.filter(pred).length / total); }
  return {
    rows: leads.length,
    dupes: LeadDedupe.audit(leads).length,
    country: pct(function (lead) { return lead.country || lead.phone_country; }),
    type: pct(function (lead) { return lead.phone_type; }),
    phone: pct(function (lead) { return lead.phone_e164; }),
    website: pct(function (lead) { return lead.website && lead.website !== "-"; }),
    contact: pct(function (lead) { return (lead.role_emails || []).length || (lead.person_emails || []).length || hasSocial(lead); })
  };
}

function passesFilter(lead) {
  const text = document.getElementById("filter-text").value.trim().toLowerCase();
  const type = document.getElementById("filter-type").value;
  const extra = document.getElementById("filter-extra").value;
  if (extra !== "skip" && lead.status === "skip") return false;
  if (text) {
    const blob = [lead.name, lead.country, lead.category, lead.query].join(" ").toLowerCase();
    if (blob.indexOf(text) === -1) return false;
  }
  if (type && lead.phone_type !== type) return false;
  if (extra === "email" && !(lead.role_emails || []).length && !(lead.person_emails || []).length) return false;
  if (extra === "whatsapp" && !(lead.socials && lead.socials.whatsapp)) return false;
  if (extra === "new" && lead.status && lead.status !== "new") return false;
  if (extra === "skip" && lead.status !== "skip") return false;
  return true;
}

function cell(value, reason) {
  const node = el("td", "", value || "—");
  if (!value && reason) node.title = reason;
  return node;
}

function render(leads) {
  benchmarks(leads);
  const section = document.getElementById("leadsSection");
  section.replaceChildren();
  const rows = leads.map(prepare).filter(function (row) { return passesFilter(row.lead); });
  const stats = report(leads);
  const head = el("p", "quiet", stats.rows + " businesses · " + stats.dupes + " duplicate keys · country " + stats.country + "% · phone type " + stats.type + "% · E.164 " + stats.phone + "% · website " + stats.website + "% · email or social " + stats.contact + "%");
  section.appendChild(head);
  if (!rows.length) {
    section.appendChild(el("div", "empty", "No listings yet. Run a search, let the map scroll, then choose Done."));
    return;
  }
  const wrap = el("div", "table-wrap");
  const table = el("table");
  const header = el("tr");
  const columns = callSheet
    ? ["Business", "Phone", "Type", "Hours", "Status", "Notes"]
    : ["Business", "Phone", "Type", "Country", "Role emails", "People", "Guess", "Socials", "Weak points", "Score"];
  columns.forEach(function (label) { header.appendChild(el("th", "", label)); });
  table.appendChild(el("thead")).appendChild(header);
  const body = el("tbody");
  rows.forEach(function (row) {
    const lead = row.lead;
    const tr = el("tr");
    const business = el("td");
    business.appendChild(el("div", "", lead.name || "—"));
    business.appendChild(el("div", "quiet", [lead.category, lead.rating, lead.query].filter(Boolean).join(" · ")));
    if (lead.primary_gap) business.appendChild(el("div", "quiet", lead.primary_gap + (lead.offer_hint ? " · " + lead.offer_hint : "")));
    tr.appendChild(business);
    if (callSheet) {
      const phone = el("td");
      if (lead.phone_e164) {
        const link = el("a", "", lead.phone_e164);
        link.href = "tel:" + lead.phone_e164;
        phone.appendChild(link);
      } else phone.textContent = lead.phone_raw || "—";
      tr.appendChild(phone);
      tr.appendChild(cell(typeLabel(lead.phone_type), lead.missing.phone_type));
      tr.appendChild(cell(lead.hours, lead.missing.hours));
      const status = el("td");
      const select = el("select");
      ["new", "called", "no_answer", "interested", "skip"].forEach(function (value) {
        const option = el("option", "", value);
        option.value = value;
        if ((lead.status || "new") === value) option.selected = true;
        select.appendChild(option);
      });
      select.onchange = function () { lead.status = select.value; save(leads); };
      status.appendChild(select);
      tr.appendChild(status);
      const notes = el("td");
      const input = el("input");
      input.value = lead.notes || "";
      input.onchange = function () { lead.notes = input.value; save(leads); };
      notes.appendChild(input);
      tr.appendChild(notes);
    } else {
      tr.appendChild(cell(lead.phone_e164 || (lead.phone !== "-" ? lead.phone : ""), lead.missing.phone_e164));
      tr.appendChild(cell(typeLabel(lead.phone_type), lead.missing.phone_type));
      tr.appendChild(cell(lead.country || lead.phone_country, lead.missing.country));
      tr.appendChild(cell((lead.role_emails || []).join(", "), lead.missing.role_emails));
      const people = el("td");
      (lead.person_emails || []).forEach(function (person) {
        people.appendChild(el("div", "", [person.name, person.title, person.email].filter(Boolean).join(" · ")));
      });
      if (!people.childNodes.length) people.textContent = "—";
      if (!lead.person_emails || !lead.person_emails.length) people.title = lead.missing.person_emails || "";
      tr.appendChild(people);
      const guess = el("td");
      if (lead.email_guess) {
        guess.append(lead.email_guess, el("span", "tag", "unverified"));
      } else {
        guess.textContent = "—";
        guess.title = lead.missing.email_guess || "";
      }
      tr.appendChild(guess);
      tr.appendChild(cell(Object.keys(lead.socials || {}).filter(function (key) { return lead.socials[key]; }).join(", "), lead.missing.socials));
      const weak = el("td");
      row.assessment.weakPoints.forEach(function (point) { weak.appendChild(el("span", "chip", point)); });
      if (!row.assessment.weakPoints.length) weak.textContent = "—";
      tr.appendChild(weak);
      tr.appendChild(el("td", "score", String(row.assessment.score)));
    }
    body.appendChild(tr);
  });
  table.appendChild(body);
  wrap.appendChild(table);
  section.appendChild(wrap);
  const actions = el("div", "actions");
  const run = el("button", "", running ? "Pause" : "Run full pass");
  run.type = "button";
  run.onclick = function () {
    if (running) { paused = true; running = false; run.textContent = "Run full pass"; return; }
    pipeline(leads);
  };
  const csv = el("button", "", "Download CSV");
  csv.type = "button";
  csv.onclick = function () { exportCSV(leads.map(prepare)); };
  const xls = el("button", "", "Download Excel");
  xls.type = "button";
  xls.onclick = function () { exportExcel(leads.map(prepare)); };
  const crm = el("button", "", "CRM CSV");
  crm.type = "button";
  crm.onclick = function () { exportCRM(leads.map(prepare)); };
  actions.append(run, csv, xls, crm);
  section.appendChild(actions);
}

function save(leads) {
  const mirror = new Promise(function (resolve) {
    try {
      const request = indexedDB.open("listings-db", 1);
      request.onupgradeneeded = function () { request.result.createObjectStore("meta"); };
      request.onsuccess = function () {
        const tx = request.result.transaction("meta", "readwrite");
        tx.objectStore("meta").put(leads, "leads");
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      };
      request.onerror = function () { resolve(); };
    } catch (err) { resolve(); }
  });
  return new Promise(function (resolve) {
    chrome.storage.local.set({ leads: leads }, function () { mirror.then(function () { resolve(); }); });
  });
}

function load() {
  chrome.storage.local.get(["lead_settings", "leads", "incoming_batch", "pending_queries"], function (stored) {
    LeadConfig.setOverlay(stored.lead_settings || {});
    let leads = stored.leads || [];
    if (stored.incoming_batch && stored.incoming_batch.length) {
      leads = LeadDedupe.cluster(leads.concat(stored.incoming_batch));
      chrome.storage.local.set({ leads: leads, incoming_batch: [] });
    }
    render(leads);
    const pending = stored.pending_queries || [];
    if (pending.length && stored.incoming_batch && stored.incoming_batch.length) {
      const next = pending[0];
      const city = stored.search_city || document.getElementById("location").value.trim();
      chrome.storage.local.set({ pending_queries: pending.slice(1) }, function () { openMaps(next, city); });
      return;
    }
    if (stored.incoming_batch && stored.incoming_batch.length && LeadConfig.get().crawl.auto_pipeline) pipeline(leads);
  });
}

function openMaps(term, city) {
  const query = encodeURIComponent(term + " in " + city);
  chrome.runtime.sendMessage({ action: "openMaps", url: "https://www.google.com/maps/search/" + query });
}

function message(payload) {
  return new Promise(function (resolve) {
    chrome.runtime.sendMessage(payload, function (response) {
      if (chrome.runtime.lastError) resolve(null);
      else resolve(response || null);
    });
  });
}

function openProfile(lead) {
  return new Promise(function (resolve) {
    let tabId = null;
    const timer = setTimeout(function () { cleanup(); resolve(); }, 30000);
    function cleanup() {
      clearTimeout(timer);
      chrome.runtime.onMessage.removeListener(listener);
      if (tabId != null) chrome.tabs.remove(tabId);
    }
    function listener(msg, sender) {
      if (!msg || msg.action !== "profileDataExtracted" || !sender.tab || sender.tab.id !== tabId) return;
      applyProfile(lead, msg.data || {});
      cleanup();
      resolve();
    }
    chrome.tabs.create({ url: lead.profile, active: false }, function (tab) {
      if (!tab) { cleanup(); resolve(); return; }
      tabId = tab.id;
      chrome.runtime.onMessage.addListener(listener);
      chrome.scripting.executeScript({ target: { tabId: tabId }, files: ["config/defaults.js", "lib/config.js", "lib/phone.js", "lib/site.js", "profileScraper.js"] });
    });
  });
}

function applyProfile(lead, data) {
  lead.place_checked = true;
  if (data.website && (!lead.website || lead.website === "-")) {
    const owned = LeadSite.ownedWebsite(data.website);
    const kind = LeadSite.socialKindFromUrl(data.website);
    if (owned) lead.website = owned;
    else if (kind) lead.socials[kind] = LeadSite.canonicalWebsite(data.website);
  }
  if (data.phone && !lead.phone_e164) {
    lead.phone_raw = data.phone;
    lead.phone = data.phone;
    lead.phone_e164 = "";
  }
  ["address", "category", "rating"].forEach(function (key) { if (data[key]) lead[key] = data[key]; });
  if (data.reviewCount !== "" && data.reviewCount != null) lead.review_count = data.reviewCount;
  if (data.hoursChecked) { lead.hours_checked = true; lead.hours = data.hours || ""; }
  if (data.bookingChecked) { lead.booking_checked = true; if (data.hasBooking) lead.has_booking = true; }
  if (data.reviewsChecked) { lead.reviews_checked = true; lead.owner_replies = data.ownerReplies; }
  if (data.socials) Object.keys(data.socials).forEach(function (key) { if (data.socials[key] && !lead.socials[key]) lead.socials[key] = data.socials[key]; });
  if (data.unclaimed) lead.unclaimed = true;
  if (data.plusCode) lead.plus_code = data.plusCode;
  if (data.lat != null) { lead.lat = data.lat; lead.lng = data.lng; }
  if (data.ownerName && !(lead.person_emails || []).some(function (person) { return person.name === data.ownerName; })) {
    lead.person_emails = lead.person_emails || [];
    lead.person_emails.push({ email: "", name: data.ownerName, title: "Owner", source: "reviews" });
  }
}

async function pipeline(leads) {
  if (running) return;
  running = true;
  paused = false;
  const progress = document.getElementById("progress");
  progress.hidden = false;
  for (let i = 0; i < leads.length; i++) {
    if (paused) break;
    const lead = leads[i];
    document.getElementById("progress-label").textContent = "Full pass · " + (i + 1) + " of " + leads.length;
    document.getElementById("progressBar").style.width = Math.round(((i + 1) / leads.length) * 100) + "%";
    if (!lead.place_checked && lead.profile) await openProfile(lead);
    if (lead.website && lead.website !== "-" && /^https?:\/\//i.test(lead.website) && !lead.website_checked) {
      const response = await message({ action: "extractEmails", website: lead.website, leadName: lead.name });
      if (response && response.success) LeadEmail.applyWebsiteResult(lead, response);
      else { lead.website_checked = true; lead.site_status = "unreachable"; }
    } else if (!lead.website || lead.website === "-") {
      lead.website_checked = true;
    }
    await save(leads);
    await new Promise(function (resolve) { setTimeout(resolve, LeadConfig.get().crawl.place_delay_ms || 0); });
  }
  running = false;
  progress.hidden = true;
  const again = LeadDedupe.cluster(leads);
  await save(again);
  render(again);
  const stats = report(again);
  showNotice(stats.rows + " businesses, " + stats.dupes + " duplicate keys.");
}

function csvCell(value) {
  return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
}

function peopleText(lead) {
  return (lead.person_emails || []).map(function (person) {
    return [person.name, person.title, person.email].filter(Boolean).join(", ");
  }).join("; ");
}

function exportCSV(rows) {
  const header = ["Name","Category","Phone E.164","Phone type","Country","Country source","Phone as captured","Website","Role emails","Person emails","Unverified email guess","Guess status","Socials","Rating","Review count","Hours","Weak points","Opportunity score","Primary gap","Gap evidence","Best angle","Profile","Address","Missing reason","Merged from","Branches","First seen","Status","Notes"];
  const lines = [header.join(",")];
  rows.forEach(function (row) {
    const lead = row.lead;
    const values = [lead.name, lead.category, lead.phone_e164, typeLabel(lead.phone_type), lead.country || lead.phone_country, lead.country_source, lead.phone_raw, lead.website === "-" ? "" : lead.website, (lead.role_emails || []).join("; "), peopleText(lead), lead.email_guess, lead.email_guess_status, Object.keys(lead.socials || {}).filter(function (key) { return lead.socials[key]; }).map(function (key) { return key + ": " + lead.socials[key]; }).join("; "), lead.rating, lead.review_count, lead.hours, row.assessment.weakPointsText, row.assessment.score, lead.primary_gap, lead.gap_evidence, lead.offer_hint, lead.profile, lead.address, LeadReasons.text(lead.missing), (lead.merged_from || []).join(" "), (lead.branches || []).length, lead.first_seen, lead.status, lead.notes];
    lines.push(values.map(csvCell).join(","));
  });
  download("\uFEFF" + lines.join("\n"), "listings.csv", "text/csv;charset=utf-8;");
}

function exportExcel(rows) {
  const header = "<tr><th>Name</th><th>Phone</th><th>Country</th><th>Website</th><th>Weak points</th><th>Score</th></tr>";
  const body = rows.map(function (row) {
    return "<tr><td>" + escape(row.lead.name) + "</td><td>" + escape(row.lead.phone_e164) + "</td><td>" + escape(row.lead.country) + "</td><td>" + escape(row.lead.website) + "</td><td>" + escape(row.assessment.weakPointsText) + "</td><td>" + row.assessment.score + "</td></tr>";
  }).join("");
  download("<html><head><meta charset='UTF-8'></head><body><table>" + header + body + "</table></body></html>", "listings.xls", "application/vnd.ms-excel");
}

function exportCRM(rows) {
  const map = LeadConfig.get().exportMap.crm_headers;
  const header = Object.keys(map);
  const lines = [header.join(",")];
  rows.forEach(function (row) {
    const lead = row.lead;
    const values = header.map(function (name) {
      const key = map[name];
      if (key === "company_name") return lead.name;
      if (key === "phone") return lead.phone_e164;
      if (key === "country") return lead.country;
      if (key === "website") return lead.website;
      if (key === "email") return peopleText(lead);
      if (key === "role_email") return (lead.role_emails || []).join("; ");
      if (key === "custom_gap") return lead.primary_gap;
      if (key === "custom_angle") return lead.offer_hint;
      return "";
    });
    lines.push(values.map(csvCell).join(","));
  });
  download("\uFEFF" + lines.join("\n"), "listings-crm.csv", "text/csv;charset=utf-8;");
}

function escape(value) {
  return String(value || "").replace(/[&<>]/g, function (ch) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]; });
}

function download(content, name, type) {
  const blob = new Blob([content], { type: type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

document.addEventListener("DOMContentLoaded", function () {
  chrome.runtime.sendMessage({ action: "registerUITab" });
  chrome.storage.local.get("lead_settings", function (stored) {
    LeadConfig.setOverlay(stored.lead_settings || {});
    load();
  });
  document.getElementById("niche-search").addEventListener("input", function (event) {
    selectedNiche = null;
    renderNicheResults(event.target.value);
  });
  document.getElementById("search-form").addEventListener("submit", function (event) {
    event.preventDefault();
    const city = document.getElementById("location").value.trim();
    const language = document.getElementById("language").value;
    const typedNiche = document.getElementById("niche-search").value.trim();
    const terms = searchTerms(selectedNiche, language).filter(Boolean);
    if (!terms.length && typedNiche) terms.push(typedNiche);
    if (!terms.length || !city) {
      showNotice("Choose a niche and a location.");
      return;
    }
    chrome.storage.local.set({ pending_queries: terms.slice(1).map(function (term) { return term; }), search_city: city }, function () {
      document.getElementById("location").dataset.city = city;
      openMaps(terms[0], city);
      showNotice("Map opened. Listings append to the ones already saved.");
    });
  });
  ["filter-text", "filter-type", "filter-extra"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", function () {
      chrome.storage.local.get("leads", function (stored) { render(stored.leads || []); });
    });
  });
  document.getElementById("call-sheet").onclick = function () {
    callSheet = !callSheet;
    chrome.storage.local.get("leads", function (stored) { render(stored.leads || []); });
  };
  document.getElementById("startOver").onclick = function () {
    if (!confirm("Clear every saved listing on this computer?")) return;
    paused = true;
    chrome.storage.local.remove(["leads", "incoming_batch", "pending_queries"], function () { render([]); });
  };
  chrome.runtime.onMessage.addListener(function (request) {
    if (request && request.action === "showSpreadsheet") load();
  });
});
