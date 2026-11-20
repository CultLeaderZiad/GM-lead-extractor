console.log("ui.js loaded - Enhanced v2.0");

let cancelled = false;
let isEmailExtractionRunning = false;

function updateProgress(current, total) {
  const container = document.getElementById("progressContainer");
  const bar = document.getElementById("progressBar");
  
  if (cancelled) {
    container.style.display = "none";
    bar.style.width = "0%";
    isEmailExtractionRunning = false;
    return;
  }

  container.style.display = "block";
  const percent = Math.round((current / total) * 100);
  bar.style.width = percent + "%";

  if (current >= total) {
    setTimeout(() => {
      if (!cancelled) {
        container.style.display = "none";
        bar.style.width = "0%";
        isEmailExtractionRunning = false;
      }
    }, 800);
  }
}

function updateLeadEmail(leadName, email) {
  console.log(`Updating UI for ${leadName} with email: ${email}`);
  
  const rows = document.querySelectorAll("#leadsTable tbody tr");
  rows.forEach(row => {
    const nameCell = row.querySelector("td:first-child");
    if (nameCell && nameCell.textContent.trim() === leadName) {
      const emailCell = row.querySelector("td:last-child");
      if (emailCell) {
        emailCell.textContent = email || "-";
        emailCell.style.backgroundColor = "#e8f5e9"; // Highlight updated
        setTimeout(() => {
          emailCell.style.backgroundColor = "";
        }, 2000);
      }
    }
  });
}

function showNotification(message, type = "info") {
  const existingNotification = document.getElementById("email-notification");
  if (existingNotification) {
    existingNotification.remove();
  }

  const notification = document.createElement("div");
  notification.id = "email-notification";
  
  const colors = {
    error: "#f44336",
    success: "#4CAF50",
    info: "#2196F3",
    warning: "#ff9800"
  };
  
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%);
    padding: 14px 24px;
    background: ${colors[type] || colors.info};
    color: white;
    border-radius: 6px;
    z-index: 10000;
    font-family: 'Inter', sans-serif;
    font-size: 14px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    max-width: 500px;
    animation: slideDown 0.3s ease;
  `;
  notification.textContent = message;
  
  document.body.appendChild(notification);
  
  setTimeout(() => {
    if (notification.parentNode) {
      notification.style.animation = "slideUp 0.3s ease";
      setTimeout(() => notification.remove(), 300);
    }
  }, 5000);
}

// Add animation styles
const style = document.createElement('style');
style.textContent = `
  @keyframes slideDown {
    from { transform: translate(-50%, -100%); opacity: 0; }
    to { transform: translate(-50%, 0); opacity: 1; }
  }
  @keyframes slideUp {
    from { transform: translate(-50%, 0); opacity: 1; }
    to { transform: translate(-50%, -100%); opacity: 0; }
  }
`;
document.head.appendChild(style);

document.addEventListener("DOMContentLoaded", () => {
  chrome.runtime.sendMessage({ action: "registerUITab" });

  const searchBtn = document.getElementById("search-btn");
  const nicheInput = document.getElementById("niche");
  const cityInput = document.getElementById("location");

  if (searchBtn && nicheInput && cityInput) {
    searchBtn.addEventListener("click", () => {
      cancelled = false;
      const niche = nicheInput.value.trim();
      const city = cityInput.value.trim();
      if (!niche || !city) {
        showNotification("Please enter both niche and city", "warning");
        return;
      }
      const query = encodeURIComponent(`${niche} in ${city}`);
      const mapsURL = `https://www.google.com/maps/search/${query}`;
      chrome.runtime.sendMessage({ action: "openMaps", url: mapsURL });
      showNotification(`Searching for "${niche}" in ${city}...`, "info");
    });
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log("Message received:", request.action);
    
    if (request.action === "showLeads" && Array.isArray(request.leads)) {
      const section = document.getElementById("leadsSection");
      const tableBody = document.getElementById("leadsTableTBody");

      section.style.display = "block";
      tableBody.innerHTML = "";

      request.leads.forEach(lead => {
        const row = document.createElement("tr");
        row.innerHTML = `
          <td>${lead.name}</td>
          <td><a href="${lead.profile}" target="_blank">View</a></td>
          <td style="word-break: break-word; max-width: 200px; white-space: normal;">
            ${lead.website && lead.website !== "-" ? `<a href="${lead.website}" target="_blank">${lead.website}</a>` : "--"}
          </td>
          <td>${lead.phone || "--"}</td>
          <td>${lead.email || "-"}</td>
        `;
        tableBody.appendChild(row);
      });
    }

    if (request.action === "updateLeadEmail") {
      updateLeadEmail(request.leadName, request.email);
    }

    if (request.action === "updateProgress") {
      updateProgress(request.current, request.total);
    }

    if (request.action === "showSpreadsheet") {
      console.log("Received showSpreadsheet");
      chrome.storage.local.set({ leads: request.leads }, () => {
        displayLeadsTable();
      });
    }

    if (request.action === "emailExtractionStarted") {
      isEmailExtractionRunning = true;
      showNotification("Email extraction started...", "info");
    }

    if (request.action === "emailExtractionComplete") {
      isEmailExtractionRunning = false;
      showNotification(`Email extraction complete! Found emails for ${request.emailsFound || 0} leads`, "success");
    }

    if (request.action === "emailExtractionError") {
      isEmailExtractionRunning = false;
      showNotification("Email extraction error: " + (request.message || "Unknown error"), "error");
    }
  });

  document.getElementById("startOver")?.addEventListener("click", () => {
    if (confirm("Are you sure you want to start over? This will clear all collected leads.")) {
      chrome.storage.local.clear(() => {
        console.log("Storage cleared");
        updateProgress(100, 100);
        chrome.runtime.sendMessage({ action: "reset" });

        document.getElementById("leadsSection").style.display = "none";
        document.getElementById("progressContainer").style.display = "none";
        document.getElementById("progressBar").style.width = "0%";

        const table = document.querySelector("#leadsSection table tbody");
        if (table) table.innerHTML = "";

        document.getElementById("niche").value = "";
        document.getElementById("location").value = "";
        cancelled = true;
        isEmailExtractionRunning = false;
        
        showNotification("All data cleared. Ready to start fresh!", "success");
      });
    }
  });
});

function displayLeadsTable() {
  const container = document.getElementById("leadsSection");
  if (!container) return;

  chrome.storage.local.get("leads", (data) => {
    const leads = data.leads || [];
    if (leads.length === 0) {
      container.innerHTML = "<p style='text-align: center; padding: 20px;'>No leads collected yet.</p>";
      container.style.display = "block";
      return;
    }

    const table = document.createElement("table");
    table.id = "leadsTable";
    table.innerHTML = `
      <thead>
        <tr>
          <th>Name</th>
          <th>Profile</th>
          <th>Website</th>
          <th>Phone</th>
          <th>Emails</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;

    const tbody = table.querySelector("tbody");
    leads.forEach((lead) => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${lead.name}</td>
        <td><a href="${lead.profile}" target="_blank" style="color: #2196F3;">View</a></td>
        <td style="word-break: break-word; max-width: 200px; white-space: normal;">
          ${lead.website && lead.website !== "-" ? `<a href="${lead.website}" target="_blank" style="color: #2196F3;">${lead.website}</a>` : "-"}
        </td>
        <td>${lead.phone || "-"}</td>
        <td>${lead.email || "-"}</td>
      `;
      tbody.appendChild(row);
    });

    container.innerHTML = "";
    container.appendChild(table);
    container.style.display = "block";

    // Create action buttons
    const actionsDiv = document.createElement("div");
    actionsDiv.style.marginTop = "16px";
    actionsDiv.style.textAlign = "center";

    const enrichBtn = document.createElement("button");
    enrichBtn.id = "enrichMissingLeads";
    enrichBtn.textContent = "Fill Missing Info";
    enrichBtn.title = "Automatically fill missing website and phone data";

    const emailBtn = document.createElement("button");
    emailBtn.id = "add-emails-btn";
    emailBtn.textContent = "Add Emails";
    emailBtn.title = "Extract business emails from websites";

    const downloadBtn = document.createElement("button");
    downloadBtn.id = "downloadCsvBtn";
    downloadBtn.textContent = "Download CSV";
    downloadBtn.title = "Export leads to CSV file";

    actionsDiv.appendChild(enrichBtn);
    actionsDiv.appendChild(emailBtn);
    actionsDiv.appendChild(downloadBtn);
    container.appendChild(actionsDiv);

    // ===== EMAIL EXTRACTION BUTTON =====
    emailBtn.addEventListener("click", async () => {
      console.log("Add Emails button clicked");
      
      if (isEmailExtractionRunning) {
        showNotification("Email extraction is already running", "warning");
        return;
      }

      cancelled = false;
      isEmailExtractionRunning = true;
      emailBtn.disabled = true;
      emailBtn.textContent = "Extracting...";
      emailBtn.style.backgroundColor = "#757575";
      
      try {
        // Get leads that need emails
        const leadsNeedingEmails = leads.filter(lead => {
          const hasWebsite = lead.website && lead.website !== "-" && lead.website.startsWith('http');
          const needsEmail = !lead.email || lead.email === "-" || lead.email === "";
          return hasWebsite && needsEmail;
        });

        console.log(`Found ${leadsNeedingEmails.length} leads needing emails`);

        if (leadsNeedingEmails.length === 0) {
          showNotification("No websites found to extract emails from. Try 'Fill Missing Info' first.", "info");
          return;
        }

        updateProgress(0, leadsNeedingEmails.length);
        showNotification(`Starting email extraction for ${leadsNeedingEmails.length} websites...`, "info");

        let emailsFound = 0;
        let failed = 0;
        
        for (let i = 0; i < leadsNeedingEmails.length; i++) {
          if (cancelled) {
            console.log("Email extraction cancelled");
            showNotification("Email extraction cancelled", "warning");
            break;
          }
          
          const lead = leadsNeedingEmails[i];
          console.log(`Processing ${i + 1}/${leadsNeedingEmails.length}: ${lead.name}`);
          
          try {
            const response = await new Promise((resolve) => {
              chrome.runtime.sendMessage({
                action: "extractEmails",
                website: lead.website,
                leadName: lead.name
              }, (response) => {
                if (chrome.runtime.lastError) {
                  console.error("Runtime error:", chrome.runtime.lastError);
                  resolve({ success: false, emails: [] });
                } else {
                  resolve(response || { success: false, emails: [] });
                }
              });
            });

            if (response && response.success && response.emails && response.emails.length > 0) {
              const emailString = response.emails.join(", ");
              console.log(`✅ Found emails for ${lead.name}: ${emailString}`);
              emailsFound++;
              
              lead.email = emailString;
              updateLeadEmail(lead.name, emailString);
            } else {
              console.log(`⚠️ No emails found for ${lead.name}`);
              failed++;
            }
            
          } catch (error) {
            console.error(`❌ Error processing ${lead.name}:`, error);
            failed++;
          }
          
          updateProgress(i + 1, leadsNeedingEmails.length);
          
          // Small delay
          await new Promise(resolve => setTimeout(resolve, 800));
        }

        // Save updated leads
        chrome.storage.local.set({ leads }, () => {
          console.log("Updated leads saved");
        });
        
        const successRate = Math.round((emailsFound / leadsNeedingEmails.length) * 100);
        showNotification(
          `Email extraction complete! Found emails for ${emailsFound}/${leadsNeedingEmails.length} leads (${successRate}%)`, 
          emailsFound > 0 ? "success" : "warning"
        );
        
      } catch (error) {
        console.error("Fatal error:", error);
        showNotification("Error during email extraction: " + error.message, "error");
      } finally {
        isEmailExtractionRunning = false;
        emailBtn.disabled = false;
        emailBtn.textContent = "Add Emails";
        emailBtn.style.backgroundColor = "";
      }
    });

    // ===== DOWNLOAD CSV BUTTON =====
    downloadBtn.addEventListener("click", () => {
      console.log("Download CSV clicked");
      if (leads.length > 0) {
        exportCSV(leads);
        showNotification(`Exported ${leads.length} leads to CSV`, "success");
      } else {
        showNotification("No leads to export", "warning");
      }
    });

    // ===== ENRICHMENT BUTTON =====
    enrichBtn.addEventListener("click", async () => {
      console.log("Fill Missing Info clicked");
      
      if (confirm("This will open tabs to collect missing information. Continue?")) {
        cancelled = false;
        enrichBtn.disabled = true;
        enrichBtn.textContent = "Processing...";
        enrichBtn.style.backgroundColor = "#757575";

        try {
          const leadsToUpdate = leads.filter(lead => 
            (!lead.phone || !lead.website || lead.phone === "-" || lead.website === "-") && 
            lead.name !== "Unnamed Business" && 
            lead.profile && 
            lead.profile.includes('google.com/maps')
          );

          if (leadsToUpdate.length === 0) {
            showNotification("All leads already have complete information!", "info");
            return;
          }

          console.log(`Processing ${leadsToUpdate.length} leads for enrichment`);
          showNotification(`Processing ${leadsToUpdate.length} leads...`, "info");

          let processed = 0;
          let updated = 0;

          for (const lead of leadsToUpdate) {
            if (cancelled) {
              console.warn("Process cancelled");
              showNotification("Enrichment cancelled", "warning");
              return;
            }

            try {
              await new Promise((resolve, reject) => {
                const timeoutId = setTimeout(() => {
                  reject(new Error("Timeout"));
                }, 30000);

                chrome.tabs.create({ url: lead.profile, active: false }, (tab) => {
                  const tabId = tab.id;

                  const cleanup = () => {
                    clearTimeout(timeoutId);
                    chrome.tabs.remove(tabId);
                  };

                  chrome.scripting.executeScript({
                    target: { tabId },
                    files: ["profileScraper.js"]
                  }, () => {
                    const listener = (msg, sender) => {
                      if (msg.action === "profileDataExtracted" && sender.tab.id === tabId) {
                        clearTimeout(timeoutId);
                        
                        let hasUpdate = false;
                        if (msg.data.website && (!lead.website || lead.website === "-")) {
                          lead.website = msg.data.website;
                          hasUpdate = true;
                        }
                        if (msg.data.phone && (!lead.phone || lead.phone === "-")) {
                          lead.phone = msg.data.phone;
                          hasUpdate = true;
                        }
                        
                        if (hasUpdate) {
                          updated++;
                          updateUI(lead);
                        }
                        
                        processed++;
                        updateProgress(processed, leadsToUpdate.length);
                        
                        chrome.runtime.onMessage.removeListener(listener);
                        cleanup();
                        resolve();
                      }
                    };

                    chrome.runtime.onMessage.addListener(listener);
                  });
                });
              });
            } catch (error) {
              console.error(`Error processing ${lead.name}:`, error.message);
              processed++;
            }

            await new Promise(r => setTimeout(r, 1500));
          }
          
          console.log("Saving updated leads");
          saveLeads(leads);
          
          chrome.storage.local.get("leads", ({ leads }) => {
            displayLeadsTable();
          });
          
          showNotification(`Enrichment complete! Updated ${updated}/${leadsToUpdate.length} leads`, "success");
          
        } catch (error) {
          console.error("Error in enrichment:", error);
          showNotification("Error during enrichment: " + error.message, "error");
        } finally {
          enrichBtn.disabled = false;
          enrichBtn.textContent = "Fill Missing Info";
          enrichBtn.style.backgroundColor = "";
        }
      }
    });
  });
}

function exportCSV(leads) {
  function escapeCSV(value) {
    if (typeof value !== "string") value = value?.toString() ?? "";
    return `"${value.replace(/"/g, '""')}"`;
  }

  const header = "Name,Website,Phone,Email,Profile,Category,Rating";
  const rows = leads.map(l =>
    [
      escapeCSV(l.name),
      escapeCSV(l.website || ""),
      escapeCSV(l.phone || ""),
      escapeCSV(l.email || ""),
      escapeCSV(l.profile || ""),
      escapeCSV(l.category || ""),
      escapeCSV(l.rating || "")
    ].join(",")
  );

  const csvContent = [header, ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const timestamp = new Date().toISOString().slice(0,10);
  link.setAttribute("href", url);
  link.setAttribute("download", `leads_${timestamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function updateUI(updatedLead) {
  const rows = document.querySelectorAll("table tr");
  rows.forEach(row => {
    const cells = row.querySelectorAll("td");
    if (cells[0] && cells[0].textContent.trim() === updatedLead.name) {
      if (cells[2]) {
        cells[2].innerHTML = updatedLead.website && updatedLead.website !== "-" 
          ? `<a href="${updatedLead.website}" target="_blank" style="color: #2196F3;">${updatedLead.website}</a>` 
          : "-";
        cells[2].style.backgroundColor = "#e8f5e9";
        setTimeout(() => { cells[2].style.backgroundColor = ""; }, 2000);
      }
      if (cells[3]) {
        cells[3].textContent = updatedLead.phone || "-";
        cells[3].style.backgroundColor = "#e8f5e9";
        setTimeout(() => { cells[3].style.backgroundColor = ""; }, 2000);
      }
    }
  });
}

function saveLeads(leads) {
  chrome.storage.local.set({ leads }, () => {
    console.log("Updated leads saved");
  });
}