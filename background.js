importScripts("lib/phone.js", "lib/site.js", "lib/email.js", "lib/scoring.js");

const CONFIG = {
  MAX_RETRIES: 3,
  RETRY_DELAY_BASE: 300,
  FETCH_TIMEOUT: 8000,
  SUBPAGE_TIMEOUT: 5000,
  MAX_CONCURRENT_PAGES: 3,
  EMAIL_CACHE_TTL: 30 * 60 * 1000
};

let uiTabId = null;
let over = false;
let emailScrapingInProgress = false;
const emailCache = new Map();

chrome.action.onClicked.addListener(function () {
  chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") });
});

chrome.runtime.onInstalled.addListener(function () {
  emailCache.clear();
});

function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function fetchWithTimeout(resource, options, timeout) {
  return Promise.race([
    fetch(resource, options),
    new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error("Fetch timed out")); }, timeout);
    })
  ]);
}

function cacheGet(url) {
  const hit = emailCache.get(url);
  if (!hit) return null;
  if (Date.now() - hit.at > CONFIG.EMAIL_CACHE_TTL) {
    emailCache.delete(url);
    return null;
  }
  return hit.value;
}

function cacheSet(url, value) {
  emailCache.set(url, { at: Date.now(), value: value });
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = new Array(Math.min(limit, items.length)).fill(0).map(async function () {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

async function fetchText(url, timeout) {
  let last = { ok: false, status: 0, text: "", ms: timeout, finalUrl: url, error: "Fetch failed" };
  for (let attempt = 0; attempt < CONFIG.MAX_RETRIES; attempt++) {
    const started = Date.now();
    try {
      const response = await fetchWithTimeout(url, {
        credentials: "omit",
        cache: "no-cache",
        redirect: "follow",
        headers: { "Accept": "text/html,application/xhtml+xml" }
      }, timeout);
      const ms = Date.now() - started;
      const text = await response.text();
      last = {
        ok: response.ok,
        status: response.status,
        text: text.slice(0, 1500000),
        ms: ms,
        finalUrl: response.url || url
      };
      if (response.status < 500 && response.status !== 429) return last;
    } catch (err) {
      last = {
        ok: false,
        status: 0,
        text: "",
        ms: Date.now() - started,
        finalUrl: url,
        error: String(err && err.message || err)
      };
    }
    if (attempt < CONFIG.MAX_RETRIES - 1) {
      await sleep(CONFIG.RETRY_DELAY_BASE * Math.pow(2, attempt));
    }
  }
  return last;
}

function classifyStatus(result) {
  if (!result || !result.status || result.status >= 500 || result.status === 404 || result.status === 410) {
    return "unreachable";
  }
  if (result.ms >= LeadScoring.SLOW_MS) return "slow";
  return "ok";
}

function emptyChecked(extra) {
  return Object.assign({
    websiteChecked: true,
    contentChecked: false,
    socials: LeadEmail.emptySocials(),
    roleEmails: [],
    personEmails: [],
    emailGuess: "",
    emailGuessStatus: "",
    emailGuessName: "",
    emailGuessTitle: "",
    hasContactForm: false,
    hasBookingLink: false,
    siteStatus: "",
    siteMs: null,
    finalUrl: ""
  }, extra || {});
}

function pageReadable(result) {
  return !!(result && result.status >= 200 && result.status < 400 && result.text);
}

async function enrichWebsite(website) {
  const owned = LeadSite.ownedWebsite(website);
  const socialKind = LeadSite.socialKindFromUrl(website);
  if (!owned) {
    const socials = LeadEmail.emptySocials();
    const canonical = LeadSite.canonicalWebsite(website);
    if (socialKind && canonical) socials[socialKind] = canonical;
    return {
      websiteChecked: false,
      socials: socials,
      roleEmails: [],
      personEmails: [],
      emailGuess: "",
      emailGuessStatus: "",
      hasContactForm: false,
      hasBookingLink: false,
      siteStatus: "",
      siteMs: null,
      finalUrl: ""
    };
  }

  const cached = cacheGet(owned);
  if (cached) return cached;

  const home = await fetchText(owned, CONFIG.FETCH_TIMEOUT);
  const status = classifyStatus(home);
  if (status === "unreachable" || !pageReadable(home)) {
    const failed = emptyChecked({
      siteStatus: status === "ok" ? "" : status,
      siteMs: home.ms,
      finalUrl: home.finalUrl || owned
    });
    cacheSet(owned, failed);
    return failed;
  }

  const base = home.finalUrl || owned;
  const pages = [LeadEmail.extractFromHtml(home.text || "")];
  const links = LeadEmail.selectSubpages(base, home.text || "");
  const subpages = await mapPool(links, CONFIG.MAX_CONCURRENT_PAGES, async function (link) {
    const fetched = await fetchText(link, CONFIG.SUBPAGE_TIMEOUT);
    if (!fetched.text || !fetched.status || fetched.status >= 500 || fetched.status === 404 || fetched.status === 410) {
      return null;
    }
    return LeadEmail.extractFromHtml(fetched.text);
  });
  subpages.forEach(function (page) {
    if (page) pages.push(page);
  });

  const domain = LeadSite.domainOf(home.finalUrl || owned) || LeadSite.domainOf(owned);
  const merged = LeadEmail.mergeExtractions(pages, domain);
  const result = {
    websiteChecked: true,
    contentChecked: true,
    socials: merged.socials,
    roleEmails: merged.roleEmails,
    personEmails: merged.personEmails,
    emailGuess: merged.emailGuess,
    emailGuessStatus: merged.emailGuessStatus,
    emailGuessName: merged.emailGuessName,
    emailGuessTitle: merged.emailGuessTitle,
    hasContactForm: merged.hasContactForm,
    hasBookingLink: merged.hasBookingLink,
    siteStatus: status,
    siteMs: home.ms,
    finalUrl: home.finalUrl || owned
  };
  cacheSet(owned, result);
  return result;
}

function verifiedEmails(result) {
  return (result.roleEmails || []).concat((result.personEmails || []).map(function (person) {
    return person.email;
  }));
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message) return;

  if (message.action === "extractEmails") {
    enrichWebsite(message.website)
      .then(function (result) {
        sendResponse({
          success: true,
          emails: verifiedEmails(result),
          roleEmails: result.roleEmails,
          personEmails: result.personEmails,
          emailGuess: result.emailGuess,
          emailGuessStatus: result.emailGuessStatus,
          emailGuessName: result.emailGuessName,
          emailGuessTitle: result.emailGuessTitle,
          socials: result.socials,
          hasContactForm: result.hasContactForm,
          hasBookingLink: result.hasBookingLink,
          contentChecked: result.contentChecked,
          siteStatus: result.siteStatus,
          siteMs: result.siteMs,
          finalUrl: result.finalUrl,
          websiteChecked: result.websiteChecked
        });
      })
      .catch(function (error) {
        sendResponse({ success: false, emails: [], error: error.message, websiteChecked: false });
      });
    return true;
  }

  if (message.action === "registerUITab") {
    if (sender.tab && sender.tab.id) uiTabId = sender.tab.id;
  }

  if (message.action === "openMaps") {
    chrome.tabs.create({ url: message.url });
  }

  if (message.action === "doneCollecting") {
    if (uiTabId !== null) {
      chrome.tabs.update(uiTabId, { active: true }, function () {
        chrome.tabs.sendMessage(uiTabId, { action: "showSpreadsheet" });
      });
    } else {
      chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") }, function (tab) {
        uiTabId = tab.id;
        setTimeout(function () {
          chrome.tabs.sendMessage(uiTabId, { action: "showSpreadsheet" });
        }, 800);
      });
    }
  }

  if (message.action === "reset") {
    over = true;
    emailScrapingInProgress = false;
    emailCache.clear();
    chrome.storage.local.clear();
    chrome.tabs.query({}, function (tabs) {
      tabs.forEach(function (tab) {
        if (tab.url && /google\.[^/]+\/maps/.test(tab.url)) chrome.tabs.remove(tab.id);
      });
    });
    if (uiTabId !== null) {
      chrome.tabs.update(uiTabId, { url: chrome.runtime.getURL("popup.html") });
    }
  }

  if (message.action === "addEmails") {
    if (emailScrapingInProgress) {
      sendResponse({ success: false, message: "Already running" });
      return;
    }
    emailScrapingInProgress = true;
    over = false;
    sendResponse({ success: true });
    chrome.storage.local.get("leads", async function (stored) {
      const leads = stored.leads || [];
      for (let index = 0; index < leads.length; index++) {
        if (over) break;
        const lead = leads[index];
        if (lead.website && lead.website !== "-" && /^https?:\/\//i.test(lead.website)) {
          try {
            const result = await enrichWebsite(lead.website);
            LeadEmail.applyWebsiteResult(lead, result);
          } catch (err) {
            lead.website_checked = true;
            lead.site_status = "unreachable";
          }
        }
        if (uiTabId !== null) {
          chrome.tabs.sendMessage(uiTabId, {
            action: "updateProgress",
            current: index + 1,
            total: leads.length
          });
        }
      }
      chrome.storage.local.set({ leads: leads }, function () {
        emailScrapingInProgress = false;
        if (uiTabId !== null) {
          chrome.tabs.sendMessage(uiTabId, { action: "showSpreadsheet", leads: leads });
        }
      });
    });
    return true;
  }
});

chrome.tabs.onRemoved.addListener(function (tabId) {
  if (tabId === uiTabId) {
    uiTabId = null;
    emailScrapingInProgress = false;
    over = true;
  }
});
