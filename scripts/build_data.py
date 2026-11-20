#!/usr/bin/env python3
"""Build data/niches.json and config/defaults.js from the source list and config files."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "sources" / "agency-niche-list.txt"
ORIGINAL = ROOT / "sources" / "niches-original.json"
CONFIG = ROOT / "config"

HEADERS = {
    "Legal & Financial",
    "Home & Garden",
    "Construction & Contractors",
    "Automotive",
    "Business & Professional",
    "Health & Medicine",
    "Travel & Transportation",
    "Shopping",
    "Education",
    "Real Estate",
    "Computers & Electronics",
    "Personal Care & Services",
    "Arts & Entertainment",
    "Community & Government",
    "Media & Communications",
    "Clothing & Accessories",
    "Food & Dining",
    "Industry & Agriculture",
    "Sports & Recreation",
    "ORIGINAL LIST",
}


def slug(text):
    text = text.lower().strip()
    text = text.replace("&", " and ")
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-") or "niche"


def norm_key(text):
    text = text.lower().replace("&", " and ")
    text = re.sub(r"[^a-z0-9\u0600-\u06ff]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def niche(label, terms_en, terms_ar, hot=False, ticket="", reachable=None, sources=None, group_id=""):
    return {
        "id": slug(label),
        "label_en": label,
        "label_ar": terms_ar[0] if terms_ar else "",
        "search_terms_en": terms_en,
        "search_terms_ar": terms_ar,
        "hot": hot,
        "ticket": ticket,
        "reachable": reachable,
        "sources": sources or [],
        "group_id": group_id,
    }


def hot_group():
    items = [
        ("Building, construction and renovation", ["construction company", "building contractor", "general contractor"], ["شركة مقاولات", "مقاول بناء", "مقاولات عامة"], True),
        ("General remodeling and renovation", ["general remodeling contractor", "home remodeling", "home renovation"], ["ترميم منازل", "تجديد منازل", "شركة ترميم"], True),
        ("Luxury home renovation", ["luxury home renovation"], ["ترميم فلل فاخرة", "تشطيبات فاخرة"], True),
        ("Villa renovation", ["villa renovation", "villa refurbishment"], ["ترميم فلل", "تجديد فلل"], True),
        ("Kitchen remodelers", ["kitchen remodeling", "kitchen renovation"], ["تجديد مطابخ", "تصميم مطابخ"], True),
        ("Bathroom remodelers", ["bathroom remodeling", "bathroom renovation"], ["تجديد حمامات", "ترميم حمامات"], True),
        ("Fit-out and interior contractors", ["fit out company", "interior fit out contractor", "interior design companies"], ["شركة تشطيبات", "مقاول ديكور", "تصميم داخلي"], True),
        ("Tree care", ["tree service", "tree surgeon", "arborist", "forestry service", "tree consultation"], ["قص أشجار", "تقليم أشجار", "خدمات الأشجار"], True),
        ("Tree removal", ["tree removal", "tree service"], ["إزالة أشجار", "قص نخيل"], True),
        ("Landscaping and gardens", ["landscaping contractor", "garden design", "landscape architect"], ["تنسيق حدائق", "تصميم حدائق", "لاندسكيب"], True),
        ("Garden maintenance", ["garden maintenance", "lawn care"], ["صيانة حدائق", "عناية بالحدائق"], True),
        ("Cleaning services", ["house cleaning", "cleaning company", "maid service"], ["شركة تنظيف", "تنظيف منازل", "تنظيف فلل"], True),
        ("Pressure washing", ["pressure washing service", "power washing"], ["غسيل بالضغط", "تنظيف بالضغط"], True),
        ("Window cleaners", ["window cleaning", "window cleaners"], ["تنظيف نوافذ", "تنظيف واجهات"], True),
        ("Roofing", ["roofing company", "roofer", "roof repair"], ["شركة عوازل", "مقاول أسقف", "عزل أسطح"], True),
        ("Roof insulation", ["roof insulation"], ["عزل أسطح", "عزل حراري"], True),
        ("Gutter installation", ["gutter installation", "gutter cleaning"], ["تركيب مزاريب", "تنظيف مزاريب"], True),
        ("Locksmiths", ["locksmith", "emergency locksmith"], ["قفال", "فتح أبواب", "مفاتيح"], True),
        ("Paving and fencing", ["fence installer", "paving contractor", "driveway contractor"], ["تركيب سياج", "مقاول أسفلت", "تبليط"], True),
        ("Fence and gate installers", ["fence installer", "gate installer"], ["تركيب أسوار", "أبواب حديد"], True),
        ("Bridal shops", ["bridal shop", "wedding dress shop"], ["محل فساتين زفاف", "فساتين عروس"], True),
        ("Wedding planners", ["wedding planner"], ["منظم حفلات زفاف", "تنسيق أعراس"], True),
        ("Wedding venues", ["wedding venue", "banquet hall"], ["قاعة أفراح", "قاعة مناسبات"], True),
        ("Catering and private dining", ["wedding catering", "catering", "private dining", "private chef"], ["تموين حفلات", "كيترينق", "ضيافة خاصة"], True),
    ]
    niches = []
    for label, en, ar, hot in items:
        niches.append(niche(label, en, ar, hot=hot, ticket="high", reachable=True, sources=["hot_list"], group_id="hot"))
    return {
        "id": "hot",
        "label_en": "Hot niches",
        "label_ar": "الأكثر طلباً",
        "niches": niches,
    }


def gulf_group():
    items = [
        ("AC and HVAC repair", ["hvac repair", "hvac companies", "air conditioning repair"], ["صيانة مكيفات", "شركة تكييف", "تصليح مكيفات"]),
        ("Home services", ["handyman", "home maintenance"], ["خدمات منزلية", "صيانة منزلية"]),
        ("Pest control", ["pest control"], ["مكافحة حشرات", "رش مبيدات"]),
        ("Car rental", ["luxury car rental", "car rental"], ["تأجير سيارات", "تأجير سيارات فاخرة"]),
        ("Limousine service", ["limousine service", "limo service"], ["ليموزين", "تأجير ليموزين"]),
        ("Training centres", ["training center", "training centre"], ["مركز تدريب", "معهد تدريب"]),
        ("Gyms", ["gym", "fitness center"], ["نادي رياضي", "جيم"]),
        ("Building materials wholesale", ["building materials wholesale", "construction materials supplier"], ["مواد بناء بالجملة", "تجارة مواد بناء"]),
        ("Spare parts wholesale", ["auto parts wholesale", "spare parts supplier"], ["قطع غيار بالجملة", "تجارة قطع غيار"]),
        ("Event venues", ["event venue", "event planning companies"], ["قاعة مناسبات", "تنظيم فعاليات"]),
    ]
    niches = []
    for label, en, ar in items:
        niches.append(niche(label, en, ar, hot=False, ticket="high", reachable=True, sources=["gulf_b2b"], group_id="gulf-b2b"))
    return {
        "id": "gulf-b2b",
        "label_en": "Gulf B2B",
        "label_ar": "أعمال الخليج",
        "niches": niches,
    }


def original_groups():
    data = json.loads(ORIGINAL.read_text(encoding="utf-8"))
    high = {"High-Ticket Home Services", "Weddings & Events (High Ticket)"}
    groups = []
    for group in data["groups"]:
        gid = "original-" + slug(group["group"])
        niches = []
        for item in group["niches"]:
            niches.append(niche(
                item["label"],
                [item["value"]],
                [],
                hot=False,
                ticket="high" if group["group"] in high else "",
                reachable=False if "dentist" in item["value"].lower() else None,
                sources=["original"],
                group_id=gid,
            ))
        groups.append({
            "id": gid,
            "label_en": group["group"],
            "label_ar": "",
            "niches": niches,
        })
    return groups


def agency_groups():
    raw = SRC.read_text(encoding="utf-8", errors="replace").splitlines()
    lines = []
    for line in raw:
        line = line.strip()
        if not line or line == "AGENCY NICHE LIST" or line.startswith("--"):
            continue
        lines.append(line)
    groups = []
    current = None
    seen_headers = set()
    i = 0
    while i < len(lines):
        line = lines[i]
        if line in HEADERS and line not in seen_headers:
            seen_headers.add(line)
            name = line
            if line == "Business & Professional" and i + 1 < len(lines) and lines[i + 1] == "Services":
                name = "Business & Professional Services"
                i += 1
            if line == "ORIGINAL LIST":
                name = "Original list"
            gid = "agency-" + slug(name)
            current = {"id": gid, "label_en": name, "label_ar": "", "niches": []}
            groups.append(current)
            i += 1
            continue
        if line.endswith("&") or line.endswith(",") or line.endswith("/"):
            if i + 1 < len(lines) and lines[i + 1] not in HEADERS:
                line = (line + " " + lines[i + 1]).strip()
                i += 1
        if current is None:
            current = {"id": "agency-ungrouped", "label_en": "Ungrouped", "label_ar": "", "niches": []}
            groups.append(current)
        current["niches"].append(niche(line, [line], [], sources=["agency_list"], group_id=current["id"]))
        i += 1
    return groups


def dedupe(groups):
    seen = {}
    used_ids = set()
    for group in groups:
        kept = []
        for item in group["niches"]:
            keys = {norm_key(item["label_en"])}
            keys.update(norm_key(term) for term in item["search_terms_en"])
            keys = {key for key in keys if key}
            match = None
            for key in keys:
                if key in seen:
                    match = seen[key]
                    break
            if match:
                for term in item["search_terms_en"]:
                    if term not in match["search_terms_en"]:
                        match["search_terms_en"].append(term)
                for term in item["search_terms_ar"]:
                    if term not in match["search_terms_ar"]:
                        match["search_terms_ar"].append(term)
                for source in item["sources"]:
                    if source not in match["sources"]:
                        match["sources"].append(source)
                if item["hot"]:
                    match["hot"] = True
                if item["ticket"] and not match["ticket"]:
                    match["ticket"] = item["ticket"]
                if item["reachable"] is False:
                    match["reachable"] = False
                elif item["reachable"] is True and match["reachable"] is None:
                    match["reachable"] = True
                if not match["label_ar"] and item["label_ar"]:
                    match["label_ar"] = item["label_ar"]
                for key in keys:
                    seen[key] = match
                continue
            base = item["id"]
            n = 2
            while item["id"] in used_ids:
                item["id"] = base + "-" + str(n)
                n += 1
            used_ids.add(item["id"])
            for key in keys:
                seen[key] = item
            kept.append(item)
        group["niches"] = kept
    return [group for group in groups if group["niches"]]


def main():
    groups = dedupe([hot_group(), gulf_group()] + original_groups() + agency_groups())
    total = sum(len(group["niches"]) for group in groups)
    hot = sum(1 for group in groups for item in group["niches"] if item["hot"])
    doc = {
        "version": 1,
        "counts": {"total": total, "hot": hot, "groups": len(groups)},
        "groups": groups,
    }
    out = ROOT / "data" / "niches.json"
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")
    bundle = {
        "phonePlans": json.loads((CONFIG / "phone-plans.json").read_text(encoding="utf-8")),
        "geo": json.loads((CONFIG / "geo.json").read_text(encoding="utf-8")),
        "scoring": json.loads((CONFIG / "scoring.json").read_text(encoding="utf-8")),
        "dedupe": json.loads((CONFIG / "dedupe.json").read_text(encoding="utf-8")),
        "emailRules": json.loads((CONFIG / "email-rules.json").read_text(encoding="utf-8")),
        "crawl": json.loads((CONFIG / "crawl.json").read_text(encoding="utf-8")),
        "socials": json.loads((CONFIG / "socials.json").read_text(encoding="utf-8")),
        "exportMap": json.loads((CONFIG / "export.json").read_text(encoding="utf-8")),
        "niches": doc,
    }
    js = "(function (root) {\n  root.LEAD_DEFAULTS = " + json.dumps(bundle, ensure_ascii=False, separators=(",", ":")) + ";\n})(typeof globalThis !== \"undefined\" ? globalThis : this);\n"
    (CONFIG / "defaults.js").write_text(js, encoding="utf-8")
    print("groups", len(groups), "niches", total, "hot", hot)


if __name__ == "__main__":
    main()
