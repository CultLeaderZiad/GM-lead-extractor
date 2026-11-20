console.log("🔧 FIXED profileScraper.js v2.0 - Waiting for page load...");

// ===== WAIT FOR PAGE TO FULLY LOAD =====
function waitForPageLoad() {
  return new Promise((resolve) => {
    if (document.readyState === 'complete') {
      console.log("✅ Page already loaded");
      setTimeout(resolve, 2000); // Still wait 2 seconds for dynamic content
    } else {
      window.addEventListener('load', () => {
        console.log("✅ Page load event fired");
        setTimeout(resolve, 2000); // Wait 2 seconds after load
      });
    }
  });
}

// ===== MAIN SCRAPING FUNCTION =====
async function scrapeProfile() {
  // Wait for page to load
  await waitForPageLoad();
  
  console.log("🔍 Starting enhanced profile scraping...");
  
  let website = null;
  let phone = null;
  let email = null;
  let address = null;
  let businessHours = null;
  let category = null;
  let rating = null;

  // ===== WEBSITE EXTRACTION =====
  const websiteSelectors = [
    'a.CsEnBe',
    'a[data-value="Website"]',
    'a[aria-label*="Website"]',
    'a[data-item-id*="authority"]',
    '.section-result-action-container a:not([href*="google.com"])',
    'a[href]:not([href*="google.com"]):not([href*="maps"]):not([href*="directions"])'
  ];

  for (const selector of websiteSelectors) {
    const element = document.querySelector(selector);
    if (element?.href && !element.href.includes('google.com')) {
      website = element.href;
      console.log(`✅ Website found via ${selector}: ${website}`);
      break;
    }
  }

  // ===== PHONE EXTRACTION =====
  const phoneSelectors = [
    'button[data-item-id*="phone"]',
    'a[href^="tel:"]',
    '[data-value="Phone"]',
    '.section-result-phone-number',
    'button[aria-label*="phone" i]',
    '[data-item-id*="phone"]'
  ];

  // Try direct selectors
  for (const selector of phoneSelectors) {
    const element = document.querySelector(selector);
    if (element) {
      if (element.href && element.href.startsWith('tel:')) {
        phone = element.href.replace('tel:', '').trim();
        console.log(`✅ Phone found via tel: link: ${phone}`);
        break;
      } else if (element.innerText) {
        const phoneText = element.innerText.trim();
        if (phoneText && phoneText.length > 5) {
          phone = phoneText;
          console.log(`✅ Phone found via selector ${selector}: ${phone}`);
          break;
        }
      } else if (element.getAttribute('aria-label')) {
        const label = element.getAttribute('aria-label');
        const match = label.match(/[\d\s\(\)\-\+]{10,}/);
        if (match) {
          phone = match[0].trim();
          console.log(`✅ Phone found via aria-label: ${phone}`);
          break;
        }
      }
    }
  }

  // Fallback: Extract from page text
  if (!phone) {
    const text = document.body.innerText || "";
    const phonePatterns = [
      /\+\d{1,4}[\s.-]?\(?\d{1,4}\)?[\s.-]?\d{1,4}[\s.-]?\d{1,9}/g,
      /\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g,
      /\+\d{2}[\s.-]?\d{2}[\s.-]?\d{4}[\s.-]?\d{4}/g,
      /\+\d{1,3}[\s.-]?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}/g
    ];

    for (const pattern of phonePatterns) {
      const matches = text.match(pattern) || [];
      const validMatches = matches.filter(match => {
        const cleaned = match.replace(/[^\d+]/g, "");
        return cleaned.length >= 10 && cleaned.length <= 15;
      });

      if (validMatches.length > 0) {
        const bestMatch = validMatches.find(match => match.includes('+')) || validMatches[0];
        phone = bestMatch.replace(/[^\d+\-\s()]/g, "").trim();
        console.log(`✅ Phone found via pattern matching: ${phone}`);
        break;
      }
    }
  }

  // ===== EMAIL EXTRACTION =====
  const emailPatterns = [
    /\b[a-zA-Z0-9](?:[a-zA-Z0-9._-]*[a-zA-Z0-9])?@[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\.[a-zA-Z]{2,}\b/g,
    /\b[a-zA-Z0-9._-]+\s*\[at\]\s*[a-zA-Z0-9.-]+\s*\[dot\]\s*[a-zA-Z]{2,}\b/gi,
    /\b[a-zA-Z0-9._-]+\s*\(at\)\s*[a-zA-Z0-9.-]+\s*\(dot\)\s*[a-zA-Z]{2,}\b/gi
  ];

  const pageText = document.body.innerText || "";
  
  for (const pattern of emailPatterns) {
    const matches = pageText.match(pattern) || [];
    const cleanedMatches = matches.map(email => 
      email.replace(/\[at\]/gi, '@')
           .replace(/\[dot\]/gi, '.')
           .replace(/\(at\)/gi, '@')
           .replace(/\(dot\)/gi, '.')
           .toLowerCase()
           .trim()
    );

    const businessEmails = cleanedMatches.filter(email => {
      const domain = email.split('@')[1];
      const personalDomains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];
      const isPersonal = personalDomains.some(pd => domain?.includes(pd));
      const isSpam = email.includes('noreply') || email.includes('no-reply');
      
      return !isPersonal && !isSpam && email.includes('@') && email.includes('.');
    });

    if (businessEmails.length > 0) {
      email = businessEmails[0];
      console.log(`✅ Email found: ${email}`);
      break;
    }
  }

  // ===== ADDRESS EXTRACTION =====
  const addressSelectors = [
    '[data-item-id*="address"]',
    '.section-result-location',
    '[data-value="Address"]',
    '.widget-pane-link',
    'button[data-item-id*="address"]'
  ];

  for (const selector of addressSelectors) {
    const element = document.querySelector(selector);
    if (element?.innerText && element.innerText.trim().length > 10) {
      address = element.innerText.trim();
      console.log(`✅ Address found: ${address}`);
      break;
    }
  }

  // ===== CATEGORY EXTRACTION =====
  const categorySelectors = [
    '.section-result-details',
    '[data-value="Category"]',
    '.widget-pane-link .fontBodyMedium',
    '.section-result-title + div'
  ];

  for (const selector of categorySelectors) {
    const element = document.querySelector(selector);
    if (element?.innerText) {
      category = element.innerText.split('·')[0].trim();
      console.log(`✅ Category found: ${category}`);
      break;
    }
  }

  // ===== RATING EXTRACTION =====
  const ratingElement = document.querySelector('.F7nice, [role="img"][aria-label*="star"]');
  if (ratingElement) {
    rating = ratingElement.innerText || ratingElement.getAttribute('aria-label') || "";
    console.log(`✅ Rating found: ${rating}`);
  }

  // ===== SEND DATA BACK =====
  const extractedData = {
    website,
    phone,
    email,
    address,
    businessHours,
    category,
    rating,
    url: window.location.href
  };

  console.log("📤 Sending extracted data:", extractedData);

  chrome.runtime.sendMessage({
    action: "profileDataExtracted",
    data: extractedData
  }, (response) => {
    if (chrome.runtime.lastError) {
      console.error("❌ Error sending message:", chrome.runtime.lastError);
    } else {
      console.log("✅ Message sent successfully");
    }
  });
}

// Execute scraping
scrapeProfile().catch(error => {
  console.error("❌ Fatal error in profile scraping:", error);
});