let uiTabId = null;
let over = false;
let emailScrapingInProgress = false;
let emailCache = {}; // Cache to avoid re-scraping same websites

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") });
});

chrome.runtime.onInstalled.addListener(() => {
  console.log("Extension installed");
  // Clear cache on install
  emailCache = {};
});

let registeredTabId = null;

function fetchWithTimeout(resource, options = {}, timeout = 8000) {
  return Promise.race([
    fetch(resource, options),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Fetch timed out")), timeout)
    )
  ]);
}

// ===== ENHANCED EMAIL VALIDATION SYSTEM =====

// Comprehensive blacklist with categories
const EMAIL_BLACKLIST = {
  // Your personal emails (keep appearing in searches)
  personalDeveloper: [
    'ziadbattor@gmail.com',
    'cultleaderziad@gmail.com',
    'team@latofonts.com',
    'ziad.sabry.dev@gmail.com',
    'cultleaderzoz.dev@gmail.com'
  ],
  
  // Generic/placeholder emails
  generic: [
    'exemple@exemple.com',
    'guest@example.com',
    'email@email.com',
    'info@yoursite.com',
    'mail@yourdomain.com',
    'info@example.com',
    'contact@mysite.com',
    'example@example.com',
    'example@domain.com',
    'example@mysite.com',
    'email@example.com',
    'email@domain.com',
    'info@companyname.com',
    'name@email.com',
    'name@domain.com',
    'myself@mycompany.com',
    'youremail@gmail.com',
    'example@mail.com',
    'test@test.com',
    'you@email.com',
    'email@company.com',
    'example@email.com',
    'user@domain.com',
    'admin@localhost',
    'email@yoursite.com',
    'webmaster@localhost',
    'john@smith.com',
    'placehoder@mail.com',
    'contacts@company.com',
    'info@mysite.com'
  ],
  
  // Google/System emails
  google: [
    'noreply@google.com',
    'support@google.com',
    'accounts-noreply@google.com',
    'googleapi@google.com',
    'no-reply@accounts.google.com'
  ],
  
  // Third-party services
  thirdParty: [
    'filler@godaddy.com',
    'info@ndiscovered.com',
    'support@moxiworks.com',
    'eben@eyebytes.com',
    'impallari@gmail.com',
    'micah@micahrich.com',
    'example@taiker.com',
    'support@webador.com'
  ]
};

// Flatten blacklist for easy checking
const FLAT_BLACKLIST = [
  ...EMAIL_BLACKLIST.personalDeveloper,
  ...EMAIL_BLACKLIST.generic,
  ...EMAIL_BLACKLIST.google,
  ...EMAIL_BLACKLIST.thirdParty
].map(e => e.toLowerCase());

// Blacklisted domains (extended)
const BLACKLISTED_DOMAINS = [
  // Google services
  'accounts.google.com',
  'support.google.com',
  'policies.google.com',
  'googletagmanager.com',
  'googleanalytics.com',
  'googlesyndication.com',
  'doubleclick.net',
  'john@doe.com',
  
  // Social media
  'facebook.com',
  'instagram.com',
  'twitter.com',
  'linkedin.com',
  'youtube.com',
  'tiktok.com',
  
  // Website builders & hosting
  'wix.com',
  'wixpress.com',
  'squarespace.com',
  'wordpress.com',
  'webador.com',
  'weebly.com',
  'godaddy.com',
  'bluehost.com',
  'hostgator.com',
  'wpengine.com',
  'kinsta.cloud',
  'kinsta.com',
  
  // Development/staging
  'localhost',
  'staging',
  'dev.',
  'test.',
  
  // Error tracking
  'sentry.io',
  'bugsnag.com',
  
  // Generic/placeholder
  'example.com',
  'test.com',
  'placeholder.com',
  'sample.com',
  'dummy.com',
  'domain.com',
  'yoursite.com',
  'mysite.com',
  'companyname.com',
  'hvac.com'
];

// Suspicious patterns in emails
const SUSPICIOUS_PATTERNS = [
  /noreply/i,
  /no-reply/i,
  /donotreply/i,
  /bounce/i,
  /mailer-daemon/i,
  /postmaster/i,
  /auto@/i,
  /automated@/i,
  /system@/i,
  /robot@/i,
  /daemon@/i,
  
  // Image files with @ symbols
  /@\d+x\./i,  // @2x. @3x. etc
  /\.png$/i,
  /\.jpg$/i,
  /\.jpeg$/i,
  /\.gif$/i,
  /\.svg$/i,
  /\.webp$/i,
  
  // Malformed emails
  /^www\./i,  // starts with www.
  /@@/,       // double @
  /@.*@/,     // multiple @
  /\s@/,      // space before @
  /@\s/,      // space after @
  
  // Marketing/web design agencies (not the actual business)
  /webdesign/i,
  /marketing/i,
  /digital/i,
  /agency/i,
  /media/i,
  /seo/i,
  /ppc/i
];

// Web design/marketing company patterns
const MARKETING_AGENCY_PATTERNS = [
  'ciwebgroup.com',
  'windrosedigital.com',
  'element502.com',
  'dv8tion.org'
];

// Personal email domains that might be legitimate for small businesses
const PERSONAL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'aol.com',
  'icloud.com',
  'mail.com',
  'protonmail.com'
];

// ===== EMAIL VALIDATION FUNCTION =====
function isValidBusinessEmail(email, websiteDomain = '') {
  if (!email || typeof email !== 'string' || email.length < 5) {
    return false;
  }
  
  const emailLower = email.toLowerCase().trim();
  const parts = emailLower.split('@');
  
  if (parts.length !== 2) return false;
  
  const [localPart, domain] = parts;
  
  // Check exact blacklist match
  if (FLAT_BLACKLIST.includes(emailLower)) {
    console.log(`❌ Blocked blacklisted email: ${emailLower}`);
    return false;
  }
  
  // Check blacklisted domains
  if (BLACKLISTED_DOMAINS.some(blocked => domain.includes(blocked))) {
    console.log(`❌ Blocked blacklisted domain: ${emailLower}`);
    return false;
  }
  
  // Check suspicious patterns
  if (SUSPICIOUS_PATTERNS.some(pattern => pattern.test(emailLower))) {
    console.log(`❌ Blocked suspicious pattern: ${emailLower}`);
    return false;
  }
  
  // Check marketing agency emails
  if (MARKETING_AGENCY_PATTERNS.some(agency => domain.includes(agency))) {
    console.log(`❌ Blocked marketing agency: ${emailLower}`);
    return false;
  }
  
  // Check for image file extensions
  if (/\.(png|jpg|jpeg|gif|svg|webp|ico|bmp)$/i.test(emailLower)) {
    console.log(`❌ Blocked image file: ${emailLower}`);
    return false;
  }
  
  // Validate email format
  if (!/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(emailLower)) {
    console.log(`❌ Invalid email format: ${emailLower}`);
    return false;
  }
  
  // Check for too short or too long local part
  if (localPart.length < 2 || localPart.length > 64) {
    console.log(`❌ Invalid local part length: ${emailLower}`);
    return false;
  }
  
  // Block personal emails UNLESS domain matches website
  if (PERSONAL_DOMAINS.some(personal => domain === personal)) {
    if (websiteDomain && !websiteDomain.includes(domain)) {
      console.log(`❌ Blocked personal email (doesn't match website): ${emailLower}`);
      return false;
    }
  }
  
  return true;
}

// ===== ENHANCED EMAIL SCRAPING =====
async function scrapeEmailFromWebsite(url, leadName = "") {
  try {
    // Check cache first
    if (emailCache[url]) {
      console.log(`📦 Using cached emails for: ${url}`);
      return emailCache[url];
    }
    
    console.log(`🔍 Scraping emails from: ${url}`);
    
    let websiteDomain = '';
    try {
      websiteDomain = new URL(url).hostname.replace('www.', '');
    } catch (e) {
      console.warn(`Invalid URL: ${url}`);
    }
    
    let htmlContent = "";
    
    try {
      const response = await fetchWithTimeout(url, {
        credentials: 'omit',
        cache: 'no-cache',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'text/html,application/xhtml+xml'
        }
      }, 8000); // Reduced timeout to 8 seconds
      
      htmlContent = await response.text();
      
    } catch (err) {
      console.warn(`⚠️ Failed to fetch ${url}: ${err.message}`);
      emailCache[url] = []; // Cache failure to avoid retry
      return [];
    }

    // Extract emails with multiple patterns
    const emailPatterns = [
      /\b[a-zA-Z0-9](?:[a-zA-Z0-9._-]*[a-zA-Z0-9])?@[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\.[a-zA-Z]{2,}\b/g,
      /\b[a-zA-Z0-9._-]+\s*\[at\]\s*[a-zA-Z0-9.-]+\s*\[dot\]\s*[a-zA-Z]{2,}\b/gi,
      /\b[a-zA-Z0-9._-]+\s*\(at\)\s*[a-zA-Z0-9.-]+\s*\(dot\)\s*[a-zA-Z]{2,}\b/gi,
      /(?:mailto:|email\s*[:=]\s*["']?)([a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})["']?/gi
    ];

    let allMatches = [];
    emailPatterns.forEach(pattern => {
      const matches = htmlContent.match(pattern) || [];
      allMatches = [...allMatches, ...matches];
    });

    // Clean and normalize emails
    allMatches = allMatches.map(email => {
      return email
        .replace(/\[at\]/gi, '@')
        .replace(/\[dot\]/gi, '.')
        .replace(/\(at\)/gi, '@')
        .replace(/\(dot\)/gi, '.')
        .replace(/mailto:/gi, '')
        .replace(/email\s*[:=]\s*["']?/gi, '')
        .replace(/["']/g, '')
        .replace(/^www\./i, '') // Remove www. prefix
        .trim()
        .toLowerCase();
    });

    // Try contact pages
    const contactLinks = [];
    const contactPatterns = [
      /href\s*=\s*["']([^"']*(?:contact|about)[^"']*)["']/gi
    ];

    contactPatterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(htmlContent)) !== null) {
        let contactUrl = match[1];
        if (contactUrl.startsWith('/')) {
          const baseUrl = new URL(url);
          contactUrl = baseUrl.origin + contactUrl;
        } else if (!contactUrl.startsWith('http')) {
          const baseUrl = new URL(url);
          contactUrl = baseUrl.origin + '/' + contactUrl;
        }
        if (!contactLinks.includes(contactUrl)) {
          contactLinks.push(contactUrl);
        }
      }
    });

    // Scrape contact pages (limit to 2)
    for (const contactUrl of contactLinks.slice(0, 2)) {
      try {
        const contactResponse = await fetchWithTimeout(contactUrl, {
          credentials: 'omit',
          cache: 'no-cache',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          }
        }, 5000);
        
        const contactText = await contactResponse.text();
        
        emailPatterns.forEach(pattern => {
          const matches = contactText.match(pattern) || [];
          const cleanedMatches = matches.map(email => 
            email
              .replace(/\[at\]/gi, '@')
              .replace(/\[dot\]/gi, '.')
              .replace(/\(at\)/gi, '@')
              .replace(/\(dot\)/gi, '.')
              .replace(/mailto:/gi, '')
              .replace(/email\s*[:=]\s*["']?/gi, '')
              .replace(/["']/g, '')
              .replace(/^www\./i, '')
              .trim()
              .toLowerCase()
          );
          allMatches = [...allMatches, ...cleanedMatches];
        });
        
      } catch (err) {
        console.warn(`Failed to scrape contact page ${contactUrl}`);
      }
    }

    // Filter with enhanced validation
    const validEmails = allMatches.filter(email => 
      isValidBusinessEmail(email, websiteDomain)
    );

    // Remove duplicates
    const uniqueEmails = [...new Set(validEmails)];
    
    // Score and sort emails
    const scoredEmails = uniqueEmails.map(email => {
      let score = 0;
      const localPart = email.split('@')[0];
      const domain = email.split('@')[1];
      
      // Higher score for business prefixes
      const businessPrefixes = ['info', 'contact', 'hello', 'sales', 'support', 'admin', 'office'];
      if (businessPrefixes.some(prefix => localPart.includes(prefix))) {
        score += 10;
      }
      
      // Higher score if domain matches website
      if (websiteDomain && (domain.includes(websiteDomain) || websiteDomain.includes(domain))) {
        score += 20;
      }
      
      // Prefer shorter, professional emails
      if (localPart.length >= 3 && localPart.length <= 15) {
        score += 5;
      }
      
      return { email, score };
    });
    
    scoredEmails.sort((a, b) => b.score - a.score);
    
    const resultEmails = scoredEmails.slice(0, 3).map(e => e.email);
    
    // Cache result
    emailCache[url] = resultEmails;
    
    console.log(`✅ Found ${resultEmails.length} valid emails for ${url}:`, resultEmails);
    
    return resultEmails;
    
  } catch (error) {
    console.error(`❌ Failed to scrape ${url}:`, error);
    emailCache[url] = [];
    return [];
  }
}

// ===== PHONE NUMBER EXTRACTION & NORMALIZATION =====
function extractPhoneFromText(text) {
  const phonePatterns = [
    /\+\d{1,3}[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g,
    /\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g,
    /\+\d{1,3}[\s.-]?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}/g,
    /\d{3}[\s.-]?\d{3}[\s.-]?\d{4}/g
  ];

  let allMatches = [];
  phonePatterns.forEach(pattern => {
    const matches = text.match(pattern) || [];
    allMatches = [...allMatches, ...matches];
  });

  const validPhones = allMatches.filter(phone => {
    const digits = phone.replace(/\D/g, '');
    return digits.length >= 10 && digits.length <= 15;
  });

  if (validPhones.length > 0) {
    // Normalize phone number
    return normalizePhoneNumber(validPhones[0]);
  }
  
  return "";
}

// Normalize phone numbers to consistent format
function normalizePhoneNumber(phone) {
  if (!phone) return "";
  
  const digits = phone.replace(/\D/g, '');
  
  // US/Canada format
  if (digits.length === 10) {
    return `+1 (${digits.slice(0,3)}) ${digits.slice(3,6)}-${digits.slice(6)}`;
  }
  
  if (digits.length === 11 && digits[0] === '1') {
    return `+1 (${digits.slice(1,4)}) ${digits.slice(4,7)}-${digits.slice(7)}`;
  }
  
  // International format - keep as is with + prefix
  if (phone.includes('+')) {
    return phone.trim();
  }
  
  return phone.trim();
}

// ===== MESSAGE HANDLERS =====

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "fetchHTML") {
    fetch(msg.url)
      .then(res => res.text())
      .then(html => sendResponse({ html }))
      .catch(err => sendResponse({ error: err.toString() }));
    return true;
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log("Background received message:", message.action);

  if (message.action === "extractEmails") {
    console.log(`Extracting emails from: ${message.website}`);
    
    scrapeEmailFromWebsite(message.website, message.leadName || "")
      .then(emails => {
        const emailArray = Array.isArray(emails) ? emails : (emails ? [emails] : []);
        console.log(`Email extraction result:`, emailArray);
        sendResponse({ 
          success: true, 
          emails: emailArray
        });
      })
      .catch(error => {
        console.error(`Email extraction failed:`, error);
        sendResponse({ 
          success: false, 
          emails: [], 
          error: error.message 
        });
      });
    
    return true;
  }

  if (message.action === "resetAndReturn") {
    console.log("START OVER MESSAGE RECEIVED");
    chrome.storage.local.clear(() => {
      console.log("Leads reset from storage");
    });
    emailCache = {}; // Clear email cache

    if (sender.tab?.id) {
      chrome.tabs.remove(sender.tab.id);
    }

    if (uiTabId !== null) {
      chrome.tabs.update(uiTabId, {
        active: true,
        url: chrome.runtime.getURL("popup.html")
      });
    } else {
      chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") });
    }
  }

  if (message.action === "registerTab") {
    registeredTabId = sender.tab?.id;
  }

  if (message.action === "registerUITab") {
    if (sender.tab?.id) {
      uiTabId = sender.tab.id;
      console.log("UI tab registered:", uiTabId);
    }
  }

  if (message.action === "openMaps") {
    chrome.tabs.create({ url: message.url }, (tab) => {
      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["maps.js"]
      });
    });
  }

  if (message.action === "doneCollecting") {
    console.log("Received 'doneCollecting'");
    if (uiTabId !== null) {
      chrome.tabs.update(uiTabId, { active: true }, () => {
        chrome.tabs.sendMessage(uiTabId, { action: "showSpreadsheet" });
      });
    } else {
      chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") }, (tab) => {
        uiTabId = tab.id;
        setTimeout(() => {
          chrome.tabs.sendMessage(uiTabId, { action: "showSpreadsheet" });
        }, 1500);
      });
    }
  }

  if (message.action === "reset") {
    over = true;
    emailScrapingInProgress = false;
    emailCache = {}; // Clear cache
    console.log("Setting over to true");
    chrome.storage.local.clear(() => {
      console.log("Storage cleared");
    });

    chrome.tabs.query({}, (tabs) => {
      tabs.forEach((tab) => {
        if (tab.url?.includes("google.com/maps")) {
          chrome.tabs.remove(tab.id);
        }
      });
    });

    if (uiTabId !== null) {
      chrome.tabs.update(uiTabId, { url: chrome.runtime.getURL("popup.html") });
    }
  }

  if (message.action === "addEmails") {
    console.log("Add Emails button clicked - starting enhanced email scraping...");
    
    if (emailScrapingInProgress) {
      console.warn("Email scraping already in progress");
      sendResponse({ success: false, message: "Email scraping already in progress" });
      return;
    }
    
    emailScrapingInProgress = true;
    over = false;
    
    sendResponse({ success: true, message: "Email scraping started" });
    
    chrome.storage.local.get("leads", async ({ leads }) => {
      try {
        if (!leads || leads.length === 0) {
          console.warn("No leads found in storage");
          emailScrapingInProgress = false;
          
          if (uiTabId !== null) {
            chrome.tabs.sendMessage(uiTabId, {
              action: "emailScrapingError",
              message: "No leads found to process"
            });
          }
          return;
        }

        console.log(`Processing ${leads.length} leads for emails`);
        const updatedLeads = [...leads];

        if (uiTabId !== null) {
          chrome.tabs.sendMessage(uiTabId, {
            action: "updateProgress",
            current: 0,
            total: updatedLeads.length
          });
        }

        for (const [index, lead] of updatedLeads.entries()) {
          if (over) {
            console.warn("Process cancelled");
            emailScrapingInProgress = false;
            return;
          }

          console.log(`Processing lead ${index + 1}/${updatedLeads.length}: ${lead.name}`);

          let emails = [];
          if (!lead.website || lead.website === "-" || lead.website === "--" || lead.website === "") {
            console.log(`Skipping ${lead.name} - no website`);
            emails = [];
          } else {
            try {
              emails = await scrapeEmailFromWebsite(lead.website, lead.name);
              console.log(`Found emails for ${lead.name}:`, emails);
              
              // Smaller delay
              await new Promise(resolve => setTimeout(resolve, 1500));
              
            } catch (error) {
              console.error(`Error scraping email for ${lead.name}:`, error);
              emails = [];
            }
          }

          const emailString = emails.length > 0 ? emails.join(", ") : "-";
          updatedLeads[index].email = emailString;

          if (uiTabId !== null) {
            try {
              chrome.tabs.sendMessage(uiTabId, {
                action: "updateProgress",
                current: index + 1,
                total: updatedLeads.length
              }, (response) => {
                if (chrome.runtime.lastError) {
                  console.warn("Failed to send progress update:", chrome.runtime.lastError);
                }
              });
            } catch (e) {
              console.warn("Error sending progress update:", e);
            }
          }

          if (uiTabId !== null && emails.length > 0) {
            try {
              chrome.tabs.sendMessage(uiTabId, {
                action: "updateLeadEmail",
                leadName: lead.name,
                email: emailString
              }, (response) => {
                if (chrome.runtime.lastError) {
                  console.warn("Failed to send email update:", chrome.runtime.lastError);
                }
              });
            } catch (e) {
              console.warn("Error sending email update:", e);
            }
          }
        }

        if (!over) {
          console.log("Enhanced email scraping completed");

          chrome.storage.local.set({ leads: updatedLeads }, () => {
            console.log("Updated leads saved to storage");
            emailScrapingInProgress = false;
            
            if (uiTabId !== null) {
              chrome.tabs.sendMessage(uiTabId, { 
                action: "showSpreadsheet", 
                leads: updatedLeads 
              }, (response) => {
                if (chrome.runtime.lastError) {
                  console.warn("Failed to send final results:", chrome.runtime.lastError);
                }
              });
            }
          });
        } else {
          emailScrapingInProgress = false;
        }
      } catch (error) {
        console.error("Fatal error in email scraping:", error);
        emailScrapingInProgress = false;
        
        if (uiTabId !== null) {
          chrome.tabs.sendMessage(uiTabId, {
            action: "emailScrapingError",
            message: "Fatal error occurred during email scraping"
          });
        }
      }
    });
    
    return true;
  }
});

chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
  if (tabId === uiTabId) {
    console.log("UI tab closed, resetting flags");
    uiTabId = null;
    emailScrapingInProgress = false;
    over = true;
  }
});