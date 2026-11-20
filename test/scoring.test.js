require("../lib/config.js");
require("../lib/site.js");
const scoring = require("../lib/scoring.js");

module.exports = function (harness) {
  const test = harness.test;
  const assert = harness.assert;

  test("a readable weak website scores every observed gap", function () {
    const result = scoring.computeAssessment({
      website: "http://shop.example",
      final_url: "http://shop.example",
      website_checked: true,
      content_checked: true,
      site_status: "slow",
      rating: "3.2",
      review_count: "4",
      reviews_checked: true,
      owner_replies: false,
      booking_checked: true,
      has_booking: false,
      hours_checked: true,
      hours: "",
      socials: {},
      has_contact_form: false
    });
    const expected = scoring.WEIGHTS.notHttps + scoring.WEIGHTS.slow + scoring.WEIGHTS.lowRating + scoring.WEIGHTS.fewReviews + scoring.WEIGHTS.ownerSilent + scoring.WEIGHTS.noBooking + scoring.WEIGHTS.noHours + scoring.WEIGHTS.noSocial + scoring.WEIGHTS.noContactChannel;
    assert.strictEqual(result.score, expected);
    ["Website not HTTPS", "Website slow to respond", "Rating below 4.0", "Few reviews", "Owner not replying to reviews", "No online booking link", "No hours listed", "No social links", "No contact form or WhatsApp link"].forEach(function (label) {
      assert.ok(result.weakPoints.indexOf(label) !== -1, label);
    });
    assert.ok(result.weakPoints.indexOf("No website") === -1);
    assert.ok(result.weakPoints.indexOf("Website unreachable") === -1);
    assert.strictEqual(result.weakPointsText, result.weakPoints.join("; "));
  });

  test("an unreachable site is not also marked slow or missing page content", function () {
    const result = scoring.computeAssessment({
      website: "http://shop.example",
      website_checked: true,
      content_checked: false,
      site_status: "unreachable",
      booking_checked: false
    });
    assert.deepStrictEqual(result.weakPoints, ["Website not HTTPS", "Website unreachable"]);
  });

  test("no website can also reach 100 when the public listing is thin", function () {
    const result = scoring.computeAssessment({
      website: "-",
      rating: 3.9,
      review_count: 9,
      reviews_checked: true,
      owner_replies: false,
      booking_checked: true,
      has_booking: false,
      hours_checked: true,
      hours: ""
    });
    assert.strictEqual(result.score, 100);
    assert.ok(result.weakPoints.indexOf("No website") !== -1);
    assert.ok(result.weakPoints.indexOf("Website not HTTPS") === -1);
    assert.ok(result.weakPoints.indexOf("Website unreachable") === -1);
  });

  test("thresholds and unknown signals are not treated as gaps", function () {
    const healthy = scoring.computeAssessment({
      website: "https://clinic.example",
      final_url: "https://clinic.example",
      website_checked: true,
      site_status: "ok",
      rating: "4.0",
      review_count: 10,
      reviews_checked: true,
      owner_replies: true,
      booking_checked: true,
      has_booking: true,
      hours_checked: true,
      hours: "Open until 9 PM",
      socials: { linkedin: "https://www.linkedin.com/company/clinic" },
      has_contact_form: true
    });
    assert.deepStrictEqual(healthy.weakPoints, []);
    assert.strictEqual(healthy.score, 0);

    const unchecked = scoring.computeAssessment({
      website: "https://clinic.example",
      rating: "",
      review_count: ""
    });
    assert.deepStrictEqual(unchecked.weakPoints, []);

    const slow = scoring.computeAssessment({
      website: "https://clinic.example",
      website_checked: true,
      site_status: "slow",
      has_contact_form: true,
      website_has_booking: true,
      socials: { instagram: "https://instagram.com/clinic" }
    });
    assert.deepStrictEqual(slow.weakPoints, ["Website slow to respond"]);
    assert.strictEqual(slow.score, scoring.WEIGHTS.slow);
  });

  test("WhatsApp covers the contact-channel and social gaps", function () {
    const result = scoring.computeAssessment({
      website: "",
      socials: { whatsapp: "https://wa.me/971501234567" },
      booking_checked: false,
      hours_checked: false
    });
    assert.deepStrictEqual(result.weakPoints, ["No website"]);
    assert.strictEqual(result.score, scoring.WEIGHTS.noWebsite);
  });

  test("documented weights match the scorer", function () {
    assert.strictEqual(scoring.FEW_REVIEWS_BELOW, 10);
    assert.strictEqual(scoring.LOW_RATING_BELOW, 4);
    assert.strictEqual(scoring.SLOW_MS, 4000);
    assert.strictEqual(scoring.SCORE_CAP, 100);
    const noSite = scoring.WEIGHTS.noWebsite + scoring.WEIGHTS.lowRating + scoring.WEIGHTS.fewReviews + scoring.WEIGHTS.ownerSilent + scoring.WEIGHTS.noBooking + scoring.WEIGHTS.noHours + scoring.WEIGHTS.noSocial + scoring.WEIGHTS.noContactChannel;
    assert.strictEqual(noSite, 100);
    assert.ok(scoring.WEIGHTS.unreachable > scoring.WEIGHTS.slow);
    assert.ok(scoring.WEIGHTS.noWebsite >= scoring.WEIGHTS.notHttps + scoring.WEIGHTS.unreachable);
  });
};
