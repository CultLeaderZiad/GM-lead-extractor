const fields = ["lead_limit", "place_delay_ms", "name_jaccard", "name_distance_m"];

function overlayFromForm(current) {
  const scoring = JSON.parse(JSON.stringify(LeadConfig.defaults().scoring));
  document.querySelectorAll("[data-weight]").forEach(function (input) {
    const rule = scoring.rules.filter(function (item) { return item.id === input.dataset.weight; })[0];
    if (rule) rule.weight = Number(input.value);
  });
  return {
    crawl: Object.assign({}, current.crawl, {
      lead_limit: Number(document.getElementById("lead_limit").value),
      place_delay_ms: Number(document.getElementById("place_delay_ms").value),
      auto_scroll: document.getElementById("auto_scroll").checked,
      auto_pipeline: document.getElementById("auto_pipeline").checked
    }),
    dedupe: Object.assign({}, current.dedupe, {
      collapse_branches: document.getElementById("collapse_branches").checked,
      name_jaccard: Number(document.getElementById("name_jaccard").value),
      name_distance_m: Number(document.getElementById("name_distance_m").value)
    }),
    scoring: scoring,
    disabled_niche_ids: current.disabled_niche_ids || [],
    custom_niches: current.custom_niches || []
  };
}

function fill(settings) {
  const crawl = settings.crawl;
  const dedupe = settings.dedupe;
  document.getElementById("lead_limit").value = crawl.lead_limit;
  document.getElementById("place_delay_ms").value = crawl.place_delay_ms;
  document.getElementById("auto_scroll").checked = !!crawl.auto_scroll;
  document.getElementById("auto_pipeline").checked = !!crawl.auto_pipeline;
  document.getElementById("collapse_branches").checked = dedupe.collapse_branches !== false;
  document.getElementById("name_jaccard").value = dedupe.name_jaccard;
  document.getElementById("name_distance_m").value = dedupe.name_distance_m;
  const host = document.getElementById("weights");
  host.replaceChildren();
  settings.scoring.rules.forEach(function (rule) {
    const label = document.createElement("label");
    label.textContent = rule.label_en;
    const input = document.createElement("input");
    input.type = "number";
    input.dataset.weight = rule.id;
    input.value = rule.weight;
    label.appendChild(input);
    host.appendChild(label);
  });
}

function load() {
  chrome.storage.local.get("lead_settings", function (stored) {
    LeadConfig.setOverlay(stored.lead_settings || {});
    fill(LeadConfig.get());
  });
}

document.getElementById("save").onclick = function () {
  chrome.storage.local.get("lead_settings", function (stored) {
    const current = stored.lead_settings || {};
    const next = overlayFromForm(LeadConfig.deepMerge(LeadConfig.defaults(), current));
    next.disabled_niche_ids = current.disabled_niche_ids || [];
    next.custom_niches = current.custom_niches || [];
    chrome.storage.local.set({ lead_settings: next }, function () {
      document.getElementById("status").textContent = "Saved on this computer.";
    });
  });
};

document.getElementById("export").onclick = function () {
  chrome.storage.local.get("lead_settings", function (stored) {
    document.getElementById("json").value = JSON.stringify(stored.lead_settings || {}, null, 2);
  });
};

document.getElementById("import").onclick = function () {
  const next = JSON.parse(document.getElementById("json").value || "{}");
  chrome.storage.local.set({ lead_settings: next }, function () { load(); });
};

document.getElementById("reset").onclick = function () {
  chrome.storage.local.remove("lead_settings", function () { load(); });
};

document.getElementById("niche-filter").addEventListener("input", function (event) {
  const query = event.target.value.trim().toLowerCase();
  const host = document.getElementById("niche-hits");
  host.replaceChildren();
  if (query.length < 2) return;
  chrome.storage.local.get("lead_settings", function (stored) {
    const disabled = new Set((stored.lead_settings && stored.lead_settings.disabled_niche_ids) || []);
    LeadConfig.get().niches.groups.forEach(function (group) {
      group.niches.forEach(function (item) {
        const blob = (item.label_en + " " + (item.label_ar || "") + " " + item.search_terms_en.join(" ")).toLowerCase();
        if (blob.indexOf(query) === -1) return;
        if (host.childNodes.length > 30) return;
        const row = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = !disabled.has(item.id);
        box.onchange = function () {
          const list = new Set((stored.lead_settings && stored.lead_settings.disabled_niche_ids) || []);
          if (box.checked) list.delete(item.id);
          else list.add(item.id);
          const settings = stored.lead_settings || {};
          settings.disabled_niche_ids = Array.from(list);
          stored.lead_settings = settings;
          chrome.storage.local.set({ lead_settings: settings });
        };
        row.append(box, document.createTextNode(" " + item.label_en));
        host.appendChild(row);
      });
    });
  });
});

document.getElementById("add-custom").onclick = function () {
  const label = document.getElementById("custom-label").value.trim();
  const term = document.getElementById("custom-term").value.trim() || label;
  if (!label) return;
  chrome.storage.local.get("lead_settings", function (stored) {
    const settings = stored.lead_settings || {};
    settings.custom_niches = settings.custom_niches || [];
    settings.custom_niches.push({
      id: "custom-" + Date.now(),
      label_en: label,
      label_ar: "",
      search_terms_en: [term],
      search_terms_ar: [],
      hot: false,
      sources: ["custom"]
    });
    chrome.storage.local.set({ lead_settings: settings }, function () {
      document.getElementById("status").textContent = "Added " + label + ".";
    });
  });
};

load();
