# Local Lead Extractor

Version 2.1 keeps the Gulf phone, email, and scoring work and adds the pieces that were still failing in real map searches.

- Duplicate businesses are merged, including across searches. The same place id, phone (even a toll-free number that did not parse), website domain, or a close name match becomes one row. Fields are combined. A separate branch farther away stays separate unless branch collapse is on.
- Saudi `800` numbers are toll-free and `920` numbers are unified. UAE `600` is unified and UAE `800` is toll-free. A number that does not match the hinted country is not rewritten into that country. UK, Australia, and other plans in `config/phone-plans.json` cover local formats when the search names that country.
- The country column uses the phone when it parsed, otherwise the address, otherwise the search location. An empty cell has a reason in the tooltip and in the CSV `Missing reason` column.
- Niches live in `data/niches.json` (about 2,200, hot group first, the original 58 search terms included, agency groups kept). The dashboard searches them in English or Arabic. Custom niches and the other rules are edited in Settings and stored on this computer.
- Done can run one pass: place pages, then each business's own website, with a checkpoint after every row. The loop stays in the listings tab, so a sleeping service worker does not drop it.
- Weak points name one best angle (Speed-to-Lead, No-Show Shield, follow-up/reviews, deal follow-up). No prices.

`node test/run.js` covers phones, dedupe, niches, and config.

# Local Lead Extractor

Collect businesses from a Google Maps search, then read public contact details from each business's own website. Listings stay in this browser. The extension does not send them to an analytics service or a lead server.

## Install

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked**.
4. Select this folder (the folder that contains `manifest.json`).
5. Click the extension icon. It opens the listings dashboard in a tab.

## Permissions

| Permission | Why it is there |
| --- | --- |
| `storage` | Save listings on this computer. |
| `tabs` | Open the map search and each place page, then return to the dashboard. |
| `scripting` | Run the place-page reader on those tabs. |
| Host access `<all_urls>` | Fetch the website listed for each business. Those sites are on arbitrary domains. |

`notifications` was removed. The extension does not call the notifications API.

The map reader also runs on `google.ae`, `google.com.sa`, `google.com.kw`, `google.com.qa`, `google.com.bh`, `google.com.om`, and `google.com.eg`. That covers a Maps redirect onto a Gulf or Egypt domain. It does not add a new permission: host access was already required to fetch business websites.

The only network requests the extension itself makes are to those business websites. It does not load remote fonts, scripts, or tracking.

## Use

1. Choose a category and a location, for example `Dental clinic` and `Dubai, UAE`.
2. Choose **Search**. A Maps tab opens.
3. Scroll the results. The counter on the map collects listings, up to 500.
4. Choose **Done** to return to the dashboard.
5. **Fill missing details** opens each place page once and reads the phone, website, hours, rating, review count, booking link, and whether an owner reply is visible.
6. **Collect contact details** reads the business website.
7. **Download CSV** exports every column as UTF-8 with a byte-order mark, so Arabic names open correctly in Excel.
8. **Reset** clears the saved listings.

The table is sorted by opportunity score, highest first. The same order is used in the CSV.

## Columns

| Column | Meaning |
| --- | --- |
| Business | Name, category, rating, review count, plus links to the website and the map profile. |
| Phone | E.164 number when the digits match a numbering plan. Otherwise the captured text is shown and the CSV E.164 cell is blank. |
| Type | `Mobile` or `Landline` when the national plan makes that distinction. Blank when it does not. |
| Country | Country of the phone number, not a guess pasted onto an unparsed number. |
| Phone as captured | The digits as they appeared, before E.164 formatting. CSV only. |
| Role emails | Shared inboxes such as `info@`, `sales@`, `support@`, `hello@`, `admin@`, `office@`, `hr@`, and `billing@`. |
| People | A named person's email, with the name and title when they appear next to it on the page. |
| Unverified guess | One `first@domain` pattern. The status column is exactly `unverified`. This is never copied into the verified email columns. |
| Socials | LinkedIn, Instagram, Facebook, and WhatsApp (`wa.me` or a WhatsApp send link) found on the site or used in place of a website. |
| Weak points | Short labels for gaps in the public listing. In the CSV they are joined with `; `. |
| Opportunity score | 0 to 100. Higher means more of those gaps. |
| Hours, address, profile | Included in the CSV. Hours are whatever was visible on the card or place page. |

## Phone numbers

Numbers are stored as E.164: a leading `+` and digits only. Subscriber digits are kept only when they were in the source. A calling code is added only when the national number matches that country's plan, or when the calling code was already dialled. A single national trunk `0` is removed for UAE, Saudi Arabia, and Egypt. No other digits are inserted or dropped to force a match. Arabic-Indic and Persian digits are converted to ASCII digits.

| Country | Code | National number | Mobile | Landline |
| --- | --- | --- | --- | --- |
| UAE | +971 | 9 or 8 digits | 9 digits starting with 5 | 8 digits starting with 2, 3, 4, 6, 7, or 9 |
| Saudi Arabia | +966 | 9 digits | Starts with 5 | Geographic numbers start with 1 |
| Kuwait | +965 | 8 digits, no trunk 0 | Starts with 4, 5, 6, or 9 | Starts with 2 |
| Qatar | +974 | 8 digits, no trunk 0 | Starts with 3, 5, 6, or 7 | Starts with 4 |
| Bahrain | +973 | 8 digits, no trunk 0 | Starts with 3 or 6 | Starts with 1 |
| Oman | +968 | 8 digits, no trunk 0 | Starts with 7 or 9 | Starts with 2 |
| Egypt | +20 | 8 to 10 digits | 10 digits starting with 10, 11, 12, or 15 | Cairo is 9 digits starting with 2. Other 8- or 9-digit numbers starting with 3–9 are landline. |

Other behaviour:

- `00` at the start is the international prefix.
- An explicit calling code wins over the map search. `+44 20 7946 0958` stays a UK number.
- If the number is in local format, the country is inferred from the search text, the address, or a `gl=` value on the Maps URL (city and country names in English or Arabic).
- A 10-digit number with no country hint is treated as US/Canada only when it matches the North American pattern. A Gulf number written with a trunk `0` is not rewritten as `+1`.
- If the hinted country and the digits do not match, the E.164 field is left blank.
- US/Canada numbers are not labelled mobile or landline. The plan does not tell those apart.

## Emails, people, and social links

Collecting contact details fetches the homepage, then up to 6 more pages on the same domain. It prefers links whose path or text looks like contact, about, team, our-team, management, or leadership, including Arabic paths such as `اتصل-بنا`, `تواصل-معنا`, `من-نحن`, `فريقنا`, `الإدارة`, and `القيادة`. Common paths fill any remaining slots. Other domains, file downloads, and the homepage itself are skipped.

The fetch uses the same style as the previous scraper: 3 attempts, 300 ms then 600 ms backoff, an 8 second homepage timeout, a 5 second timeout on extra pages, 3 pages in flight, and a 30 minute cache. Failures are cached after the retries are used up.

Role inboxes and named-person emails are stored separately. A person email keeps a name and title when they are in the same small block of text, in English or Arabic.

If an owner, founder, or manager is named and has no email, the extension stores one guess: the Latin first name plus `@` plus the site domain, for example `ahmed@clinic.ae`. The status is `unverified`. The guess is not treated as a found address. Names written only in Arabic are not transliterated, so no guess is created for them. There is no SMTP probe and no paid enrichment API.

Placeholder addresses, image-file false positives, and common website-builder or error-tracking domains are dropped.

## Opportunity score

Each observed gap adds the points below. The total is capped at 100. A gap is scored only when the extension actually saw it. Missing data is not treated as a gap.

| Weak point | Points | When it is added |
| --- | --- | --- |
| No website | 26 | There is no owned website. A Facebook, Instagram, LinkedIn, or WhatsApp link is stored as a social link instead. |
| Website not HTTPS | 10 | The final URL, after redirects, still starts with `http://`. |
| Website unreachable | 16 | The homepage timed out, failed to connect, or returned 404, 410, or a 5xx status. |
| Website slow to respond | 8 | The homepage responded, and took 4 seconds or longer. Not combined with unreachable. |
| Rating below 4.0 | 12 | A rating was visible and is under 4.0. A 4.0 rating is not flagged. |
| Few reviews | 8 | A review count was visible and is under 10, including zero. |
| Owner not replying to reviews | 12 | Review text was visible, there is at least one review, and no owner response was visible. |
| No online booking link | 8 | The place page or a readable website was checked and neither had a booking or appointment link. |
| No hours listed | 8 | The place page was checked and no hours were visible. |
| No social links | 12 | No LinkedIn, Instagram, Facebook, or WhatsApp link. For a business with no website this is assumed unless one of those links was already found. For a website, only after the HTML was readable. |
| No contact form or WhatsApp link | 14 | No contact form and no WhatsApp link. Same visibility rule as social links. |

A refusal such as HTTP 403 is not called unreachable, and it is not used to claim the site has no form or social links.

Two reference totals:

- No website, no social link, no WhatsApp link, rating under 4.0, under 10 reviews, owner not replying, no booking link, and no hours: **100**.
- A readable `http://` site that is slow and has every content and listing gap above: **92**.

`No website` (26) is equal to `Website not HTTPS` (10) plus `Website unreachable` (16), so a missing site counts at least as much as a dead insecure one before the other gaps are added.

## Limits that stayed in place

- At most 500 listings per search. A new search query on the map starts a fresh list.
- Duplicates collapse by profile URL, then by name plus E.164 phone, then by name plus website. The fuller record is kept.
- Email results are cached in the service worker for 30 minutes.
- Website fetches retry up to 3 times.

## Tests

No extra packages are required.

```bash
node test/run.js
```

The phone tests cover UAE, Saudi Arabia, Kuwait, Qatar, Bahrain, Oman, Egypt, UK, France, and US/Canada numbers, including local formats, trunk zeros, Arabic-Indic digits, and numbers that must not be rewritten as `+1`. The email tests cover role versus person classification, a nearby name and title, Arabic titles, the unverified guess, and social links.
