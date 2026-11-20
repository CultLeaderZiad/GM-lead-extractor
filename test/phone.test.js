require("../lib/config.js");
const phone = require("../lib/phone.js");

function nationalDigits(result) {
  const digits = result.e164.replace(/\D/g, "");
  if (result.callingCode && digits.startsWith(result.callingCode)) {
    return digits.slice(result.callingCode.length);
  }
  return digits;
}

function assertNoFabricatedDigits(assert, input, result) {
  if (!result.e164) return;
  const inputDigits = phone.toAsciiDigits(input).replace(/\D/g, "");
  const national = nationalDigits(result);
  assert.ok(national && inputDigits.includes(national), national + " was not present in " + inputDigits);
}

module.exports = function (harness) {
  const test = harness.test;
  const assert = harness.assert;

  function check(input, context, expected) {
    const result = phone.normalizePhone(input, context);
    assertNoFabricatedDigits(assert, input, result);
    assert.strictEqual(result.e164, expected.e164, input);
    assert.strictEqual(result.type, expected.type, input + " type");
    assert.strictEqual(result.country, expected.country, input + " country");
    if (expected.label) assert.strictEqual(result.countryLabel, expected.label, input + " label");
  }

  test("UAE mobile local and international formats", function () {
    check("050 123 4567", { countryHint: "AE" }, { e164: "+971501234567", type: "mobile", country: "AE", label: "UAE" });
    check("٠٥٠١٢٣٤٥٦٧", { countryHint: "AE" }, { e164: "+971501234567", type: "mobile", country: "AE", label: "UAE" });
    check("+971 50 123 4567", {}, { e164: "+971501234567", type: "mobile", country: "AE", label: "UAE" });
    check("00971 50 123 4567", {}, { e164: "+971501234567", type: "mobile", country: "AE", label: "UAE" });
    check("+971 050 123 4567", {}, { e164: "+971501234567", type: "mobile", country: "AE", label: "UAE" });
    check("971501234567", {}, { e164: "+971501234567", type: "mobile", country: "AE", label: "UAE" });
  });

  test("UAE landline keeps the Dubai area code", function () {
    check("04 312 3456", { searchText: "plumbers in Dubai" }, { e164: "+97143123456", type: "landline", country: "AE", label: "UAE" });
    check("+971 4 312 3456", {}, { e164: "+97143123456", type: "landline", country: "AE", label: "UAE" });
  });

  test("Saudi mobile and Riyadh landline", function () {
    check("0551234567", { searchText: "restaurants in Riyadh" }, { e164: "+966551234567", type: "mobile", country: "SA", label: "Saudi Arabia" });
    check("011 234 5678", { countryHint: "SA" }, { e164: "+966112345678", type: "landline", country: "SA", label: "Saudi Arabia" });
    check("+966 55 123 4567", {}, { e164: "+966551234567", type: "mobile", country: "SA", label: "Saudi Arabia" });
    check("+966 011 234 5678", {}, { e164: "+966112345678", type: "landline", country: "SA", label: "Saudi Arabia" });
  });

  test("Kuwait, Qatar, Bahrain, and Oman 8-digit plans", function () {
    check("5123 4567", { countryHint: "KW" }, { e164: "+96551234567", type: "mobile", country: "KW", label: "Kuwait" });
    check("+965 2222 3333", {}, { e164: "+96522223333", type: "landline", country: "KW", label: "Kuwait" });
    check("33123456", { searchText: "cafes in Doha" }, { e164: "+97433123456", type: "mobile", country: "QA", label: "Qatar" });
    check("44445555", { countryHint: "QA" }, { e164: "+97444445555", type: "landline", country: "QA", label: "Qatar" });
    check("36001234", { countryHint: "BH" }, { e164: "+97336001234", type: "mobile", country: "BH", label: "Bahrain" });
    check("17001234", { address: "Manama, Bahrain" }, { e164: "+97317001234", type: "landline", country: "BH", label: "Bahrain" });
    check("91234567", { searchText: "Muscat" }, { e164: "+96891234567", type: "mobile", country: "OM", label: "Oman" });
    check("24123456", { countryHint: "OM" }, { e164: "+96824123456", type: "landline", country: "OM", label: "Oman" });
  });

  test("Egypt mobile and Cairo landline", function () {
    check("010 1234 5678", { countryHint: "EG" }, { e164: "+201012345678", type: "mobile", country: "EG", label: "Egypt" });
    check("+20 10 1234 5678", {}, { e164: "+201012345678", type: "mobile", country: "EG", label: "Egypt" });
    check("02 2345 6789", { searchText: "Cairo, Egypt" }, { e164: "+20223456789", type: "landline", country: "EG", label: "Egypt" });
    check("+20 2 2345 6789", {}, { e164: "+20223456789", type: "landline", country: "EG", label: "Egypt" });
  });

  test("generic international and NANP numbers stay intact", function () {
    check("+44 20 7946 0958", {}, { e164: "+442079460958", type: "landline", country: "GB", label: "United Kingdom" });
    check("+33 1 42 68 53 00", {}, { e164: "+33142685300", type: "landline", country: "FR", label: "France" });
    check("+1 (415) 555-0134", {}, { e164: "+14155550134", type: "", country: "NANP", label: "US/CA" });
    check("4155550134", { searchText: "Austin, TX" }, { e164: "+14155550134", type: "", country: "US", label: "United States" });
    check("2015550123", {}, { e164: "+12015550123", type: "", country: "NANP", label: "US/CA" });
  });

  test("local Gulf numbers are not rewritten as US numbers", function () {
    const kuwait = phone.normalizePhone("51234567", { countryHint: "KW" });
    assert.strictEqual(kuwait.e164, "+96551234567");
    assert.ok(!kuwait.e164.startsWith("+1"));

    const bareTrunk = phone.normalizePhone("0501234567", {});
    assert.strictEqual(bareTrunk.e164, "");

    const eightDigit = phone.normalizePhone("51234567", {});
    assert.strictEqual(eightDigit.e164, "");

    const hintedAway = phone.normalizePhone("4155550134", { countryHint: "AE" });
    assert.strictEqual(hintedAway.e164, "");
  });

  test("incomplete numbers are left blank instead of padded", function () {
    ["12345", "+971 50 123", "05123", "", "-", "not a phone"].forEach(function (input) {
      const result = phone.normalizePhone(input, { countryHint: "AE" });
      assert.strictEqual(result.e164, "", input);
      assert.strictEqual(result.valid, false);
    });
    const ext = phone.normalizePhone("050 123 4567 ext 99", { countryHint: "AE" });
    assert.strictEqual(ext.e164, "+971501234567");
    assert.ok(!ext.e164.endsWith("99"));
  });

  test("country is inferred from the map search, address, and locale", function () {
    assert.strictEqual(phone.inferCountry({ searchText: "dental clinic in Dubai" }), "AE");
    assert.strictEqual(phone.inferCountry({ searchText: "مطاعم في الرياض" }), "SA");
    assert.strictEqual(phone.inferCountry({ searchText: "Kuwait City" }), "KW");
    assert.strictEqual(phone.inferCountry({ url: "https://www.google.com/maps/search/cafes+in+Doha?hl=en&gl=qa" }), "QA");
    assert.strictEqual(phone.inferCountry({ address: "Manama, Bahrain" }), "BH");
    assert.strictEqual(phone.inferCountry({ searchText: "Muscat, Oman" }), "OM");
    assert.strictEqual(phone.inferCountry({ searchText: "Cairo, Egypt" }), "EG");
    assert.strictEqual(phone.inferCountry({ searchText: "Austin, TX" }), "US");
    assert.strictEqual(phone.inferCountry({}), "");
    const fromSearch = phone.normalizePhone("0501234567", { searchText: "clinics in Abu Dhabi" });
    assert.strictEqual(fromSearch.e164, "+971501234567");
    assert.strictEqual(fromSearch.type, "mobile");
  });

  test("Saudi 800 and 920 and UAE 600 are typed and not invented", function () {
    check("+966 800 124 4444", { searchText: "Jeddah" }, { e164: "+9668001244444", type: "toll_free", country: "SA", label: "Saudi Arabia" });
    check("8001244444", { countryHint: "SA" }, { e164: "+9668001244444", type: "toll_free", country: "SA", label: "Saudi Arabia" });
    check("+966920012345", {}, { e164: "+966920012345", type: "unified", country: "SA", label: "Saudi Arabia" });
    check("600522222", { searchText: "Jeddah" }, { e164: "+971600522222", type: "unified", country: "AE", label: "UAE" });
    const incomplete = phone.normalizePhone("800123456", { countryHint: "SA" });
    assert.notStrictEqual(incomplete.e164, "+966800123456");
    check("020 7946 0958", { searchText: "London" }, { e164: "+442079460958", type: "landline", country: "GB", label: "United Kingdom" });
    check("0800 488 0683", { searchText: "London" }, { e164: "+448004880683", type: "toll_free", country: "GB", label: "United Kingdom" });
    check("0412 345 678", { searchText: "Sydney" }, { e164: "+61412345678", type: "mobile", country: "AU", label: "Australia" });
    const country = phone.resolveCountry({ country_hint: "SA", search_text: "car rental in Jeddah", phone_e164: "" });
    assert.strictEqual(country.code, "SA");
    assert.strictEqual(country.source, "search");
  });
};
