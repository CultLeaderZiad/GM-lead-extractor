console.log("🧠 SMART RESET - maps.js v8.0");

// ========================================
// GLOBAL STATE
// ========================================

let isScraping = false;
let observerStarted = false;

// ========================================
// INIT
// ========================================

injectOverlayUI();

waitForFeed().then(() => {
  console.log("✅ Feed loaded - checking if new search...");
  
  // SMART RESET: Detect if this is a new search
  const currentQuery = extractSearchQuery();
  const lastQuery = localStorage.getItem("lastSearchQuery");
  
  if (currentQuery && currentQuery !== lastQuery) {
    // NEW SEARCH - Clear old data
    console.log(`🆕 New search detected: "${currentQuery}"`);
    console.log(`🗑️ Clearing old data from: "${lastQuery}"`);
    localStorage.removeItem("leads");
    localStorage.setItem("lastSearchQuery", currentQuery);
    updateLeadCount(0);
    
    // Start fresh
    scrapeLeads(false); // false = replace mode
  } else {
    // SAME SEARCH - Continue merging
    console.log(`➕ Continuing search: "${currentQuery}"`);
    scrapeLeads(true); // true = merge mode
    
    // Restore existing count
    const existing = JSON.parse(localStorage.getItem("leads") || "[]");
    if (existing.length > 0) {
      console.log(`📊 Resuming with ${existing.length} existing leads`);
      updateLeadCount(existing.length);
    }
  }
  
  startObservingFeed();
});

// ========================================
// EXTRACT SEARCH QUERY FROM URL
// ========================================

function extractSearchQuery() {
  try {
    const url = window.location.href;
    const match = url.match(/\/maps\/search\/([^/@]+)/);
    if (match && match[1]) {
      // Decode URL-encoded query
      return decodeURIComponent(match[1]);
    }
  } catch (e) {
    console.warn("Could not extract search query:", e);
  }
  return null;
}

// ========================================
// UI OVERLAY
// ========================================

function injectOverlayUI() {
  if (document.getElementById("lead-overlay-ui")) return;

  const overlay = document.createElement("div");
  overlay.id = "lead-overlay-ui";

  overlay.innerHTML = `
    <div style="
      position: fixed;
      top: 20px;
      right: 20px;
      background: #ffffff;
      border: 1px solid #ddd;
      border-radius: 10px;
      padding: 16px 18px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.15);
      z-index: 999999;
      font-family: Arial, sans-serif;
      font-size: 14px;
      width: 280px;
    ">
      <div style="margin-bottom: 12px;">
        <strong>Listings Collected:</strong>
        <span id="lead-count" style="font-weight:bold; font-size:18px; color:#2196F3;">0</span>
      </div>

      <div style="margin-bottom: 10px; font-size: 11px; color: #666;">
        <span id="search-query">Loading...</span>
      </div>

      <div style="display:flex; gap:10px;">
        <button id="start-over-btn" style="
          flex:1;
          padding:8px;
          background:#888;
          color:#fff;
          border:none;
          border-radius:6px;
          cursor:pointer;
          font-size:13px;
        ">Start Over</button>

        <button id="done-btn" style="
          flex:1;
          padding:8px;
          background:#4caf50;
          color:#fff;
          border:none;
          border-radius:6px;
          cursor:pointer;
          font-size:13px;
        ">Done ✅</button>
      </div>

      <div style="margin-top: 10px; font-size: 11px; color: #999; text-align: center;">
        Scroll/pan to collect more
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  // Update search query display
  const query = extractSearchQuery();
  if (query) {
    document.getElementById("search-query").textContent = `Search: ${query}`;
  }

  document.getElementById("start-over-btn").onclick = () => {
    if (confirm("Clear all leads and start over?")) {
      localStorage.removeItem("leads");
      localStorage.removeItem("lastSearchQuery");
      updateLeadCount(0);
      console.log("🗑 Leads cleared - next search will be fresh");
    }
  };

  document.getElementById("done-btn").onclick = () => {
    const leads = JSON.parse(localStorage.getItem("leads") || "[]");
    chrome.storage.local.set({ leads }, () => {
      chrome.runtime.sendMessage({ action: "doneCollecting" });
    });
  };
}

function updateLeadCount(n) {
  const el = document.getElementById("lead-count");
  if (el) el.textContent = n;
}

// ========================================
// WAIT FOR FEED
// ========================================

function waitForFeed() {
  return new Promise(resolve => {
    let attempts = 0;
    const check = () => {
      const feed = document.querySelector('[role="feed"]');
      if (feed) {
        resolve();
      } else if (attempts++ < 20) {
        setTimeout(check, 500);
      } else {
        console.error("❌ Feed not found");
        resolve();
      }
    };
    check();
  });
}

// ========================================
// ENHANCED SCRAPER
// ========================================

function scrapeLeads(merge = true) {
  if (isScraping) {
    console.log("⏳ Already scraping, skipping...");
    return;
  }
  
  isScraping = true;

  const cards = document.querySelectorAll('div[role="article"]');
  console.log(`📦 Scraping ${cards.length} cards`);

  if (cards.length === 0) {
    console.warn("⚠️ No cards found");
    isScraping = false;
    return;
  }

  const scraped = [];

  cards.forEach(card => {
    // === NAME ===
    let name = "";
    const nameEl = card.querySelector('.fontHeadlineSmall');
    if (nameEl?.innerText) {
      name = nameEl.innerText.trim();
    }
    
    if (!name) {
      const nameEl2 = card.querySelector('div.qBF1Pd');
      if (nameEl2?.innerText) {
        name = nameEl2.innerText.split('\n')[0].trim();
      }
    }
    
    if (!name && card.getAttribute('aria-label')) {
      name = card.getAttribute('aria-label').trim();
    }

    // === PROFILE ===
    let profile = "";
    const linkEl = card.querySelector("a[href*='/maps/place/']") || card.querySelector("a.hfpxzc");
    if (linkEl?.href) {
      profile = linkEl.href.split('?')[0];
    }

    if (!name || !profile) {
      return;
    }

    // === PHONE ===
    let phone = "-";
    const phoneButtons = card.querySelectorAll('button[aria-label]');
    for (const btn of phoneButtons) {
      const label = btn.getAttribute('aria-label') || '';
      if (label.includes('Phone') || label.includes('Call')) {
        const match = label.match(/[\d\s\(\)\-\+]{10,}/);
        if (match) {
          phone = match[0].trim();
          break;
        }
      }
    }
    
    if (phone === "-") {
      const spans = card.querySelectorAll('span');
      for (const span of spans) {
        const text = span.innerText || '';
        const match = text.match(/[\+]?[\d\s\(\)\-]{10,}/);
        if (match && match[0].replace(/\D/g, '').length >= 10) {
          phone = match[0].trim();
          break;
        }
      }
    }

    // === WEBSITE ===
    let website = "-";
    const websiteLink = card.querySelector('a[aria-label*="Website"], a[data-tooltip*="Website"]');
    if (websiteLink?.href && !websiteLink.href.includes('google.com')) {
      website = websiteLink.href;
    }
    
    if (website === "-") {
      const links = card.querySelectorAll('a[href^="http"]');
      for (const link of links) {
        if (!link.href.includes('google.com') && !link.href.includes('gstatic')) {
          website = link.href;
          break;
        }
      }
    }

    // === CATEGORY ===
    let category = "";
    const categorySpans = card.querySelectorAll('.fontBodyMedium');
    for (const span of categorySpans) {
      const text = span.innerText || '';
      if (text && !text.includes('star') && !text.includes('review')) {
        category = text.split('·')[0].trim();
        break;
      }
    }

    // === RATING ===
    let rating = "";
    const ratingEl = card.querySelector('[role="img"][aria-label*="star"]');
    if (ratingEl) {
      const label = ratingEl.getAttribute('aria-label') || '';
      const match = label.match(/[\d\.]+/);
      if (match) rating = match[0];
    }

    scraped.push({
      name: name,
      profile: profile,
      phone: phone,
      website: website,
      category: category,
      rating: rating,
      email: "-"
    });
  });

  console.log(`✅ Extracted ${scraped.length} leads from ${cards.length} cards`);

  // === MERGE OR REPLACE ===
  let combined;
  if (merge) {
    // MERGE MODE - Add to existing
    const existing = JSON.parse(localStorage.getItem("leads") || "[]");
    combined = [...existing];
    
    let newCount = 0;
    let updatedCount = 0;
    
    scraped.forEach(lead => {
      const existingIndex = combined.findIndex(e => e.profile === lead.profile);
      
      if (existingIndex === -1) {
        combined.push(lead);
        newCount++;
        console.log(`➕ Added: ${lead.name}`);
      } else {
        const existing = combined[existingIndex];
        combined[existingIndex] = {
          name: existing.name || lead.name,
          profile: existing.profile,
          phone: (existing.phone !== '-' ? existing.phone : lead.phone),
          website: (existing.website !== '-' ? existing.website : lead.website),
          category: existing.category || lead.category,
          rating: existing.rating || lead.rating,
          email: existing.email || lead.email
        };
        
        if ((existing.phone === '-' && lead.phone !== '-') || 
            (existing.website === '-' && lead.website !== '-')) {
          updatedCount++;
        }
      }
    });
    
    if (newCount > 0) {
      console.log(`🎉 Added ${newCount} new leads (Total: ${combined.length})`);
    } else if (updatedCount > 0) {
      console.log(`🔄 Updated ${updatedCount} leads (Total: ${combined.length})`);
    } else {
      console.log(`📊 No new leads (Total: ${combined.length})`);
    }
  } else {
    // REPLACE MODE - Start fresh
    combined = scraped;
    console.log(`🆕 Fresh start: ${combined.length} leads`);
  }

  localStorage.setItem("leads", JSON.stringify(combined));
  updateLeadCount(combined.length);

  chrome.runtime.sendMessage({ type: "leadsUpdated" });

  isScraping = false;
}

// ========================================
// STABLE FEED OBSERVER
// ========================================

function startObservingFeed() {
  if (observerStarted) return;
  observerStarted = true;

  const feed = document.querySelector('[role="feed"]');
  if (!feed) {
    console.warn("❌ Feed not found for observation");
    return;
  }

  let debounceTimer = null;
  let lastCardCount = 0;

  const observer = new MutationObserver(() => {
    clearTimeout(debounceTimer);

    debounceTimer = setTimeout(() => {
      const currentCards = document.querySelectorAll('div[role="article"]');
      const currentCount = currentCards.length;
      
      if (currentCount !== lastCardCount && currentCount > 0) {
        console.log(`📦 Feed changed: ${lastCardCount} → ${currentCount} cards`);
        console.log("🔄 Merging new leads...");
        lastCardCount = currentCount;
        scrapeLeads(true); // Always merge when observing
      }
    }, 1500);
  });

  observer.observe(feed, {
    childList: true,
    subtree: true
  });

  console.log("👀 Feed observer started (stable mode)");
}
