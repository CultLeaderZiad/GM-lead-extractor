require("../lib/config.js");
require("../lib/site.js");
const email = require("../lib/email.js");

module.exports = function (harness) {
  const test = harness.test;
  const assert = harness.assert;

  test("role inboxes are separated from named people", function () {
    ["info", "sales", "support", "contact", "hello", "admin", "office", "billing", "hr"].forEach(function (local) {
      assert.strictEqual(email.classifyEmail(local + "@noor-dental.ae"), "role", local);
    });
    assert.strictEqual(email.classifyEmail("sales.dubai@noor-dental.ae"), "role");
    assert.strictEqual(email.classifyEmail("info1@noor-dental.ae"), "role");
    assert.strictEqual(email.classifyEmail("fatima.alhashimi@noor-dental.ae"), "person");
    assert.strictEqual(email.classifyEmail("john.smith@noor-dental.ae"), "person");
    assert.strictEqual(email.classifyEmail("sara@noor-dental.ae"), "person");
    assert.strictEqual(email.classifyEmail("media@noor-dental.ae"), "role");
  });

  test("junk addresses are invalid and stay out of both lists", function () {
    assert.strictEqual(email.classifyEmail("logo@2x.png"), "invalid");
    assert.strictEqual(email.classifyEmail("info@example.com"), "invalid");
    assert.strictEqual(email.classifyEmail("noreply@noor-dental.ae"), "invalid");
    assert.strictEqual(email.classifyEmail("john@smith.com"), "invalid");
  });

  test("a nearby name and title are kept with the person email", function () {
    const html = [
      "<div>",
      "<h3>Fatima Al Hashimi</h3>",
      "<p>General Manager</p>",
      "<a href='mailto:fatima@noor-dental.ae'>fatima@noor-dental.ae</a>",
      "<p>Or email info@noor-dental.ae</p>",
      "</div>"
    ].join("");
    const extracted = email.extractFromHtml(html);
    assert.deepStrictEqual(extracted.roleEmails, ["info@noor-dental.ae"]);
    assert.strictEqual(extracted.personEmails.length, 1);
    assert.strictEqual(extracted.personEmails[0].email, "fatima@noor-dental.ae");
    assert.strictEqual(extracted.personEmails[0].name, "Fatima Al Hashimi");
    assert.strictEqual(extracted.personEmails[0].title, "General Manager");
  });

  test("an Arabic title next to a named email is kept", function () {
    const html = "<section><h2>فاطمة الهاشمي</h2><p>المدير العام</p><a href='mailto:fatima@noor-dental.ae'>fatima@noor-dental.ae</a></section>";
    const person = email.extractFromHtml(html).personEmails[0];
    assert.ok(person);
    assert.strictEqual(person.email, "fatima@noor-dental.ae");
    assert.strictEqual(person.name, "فاطمة الهاشمي");
    assert.strictEqual(person.title, "المدير العام");
  });

  test("one unverified guess is separate from verified emails", function () {
    const html = "<article><h2>Ahmed Al Maktoum</h2><p>Owner</p><p>Call the clinic for details.</p><p>info@noor-dental.ae</p></article>";
    const merged = email.mergeExtractions([email.extractFromHtml(html)], "noor-dental.ae");
    assert.strictEqual(merged.emailGuess, "ahmed@noor-dental.ae");
    assert.strictEqual(merged.emailGuessStatus, "unverified");
    assert.ok(merged.roleEmails.indexOf(merged.emailGuess) === -1);
    assert.ok(!merged.personEmails.some(function (person) { return person.email === merged.emailGuess; }));
    assert.ok(merged.roleEmails.indexOf("info@noor-dental.ae") !== -1);
  });

  test("a guess is skipped when that person already has an email", function () {
    const html = "<article><h2>Ahmed Al Maktoum</h2><p>Owner</p><a href='mailto:ahmed@noor-dental.ae'>ahmed@noor-dental.ae</a></article>";
    const merged = email.mergeExtractions([email.extractFromHtml(html)], "noor-dental.ae");
    assert.strictEqual(merged.emailGuess, "");
    assert.strictEqual(merged.emailGuessStatus, "");
    assert.strictEqual(merged.personEmails[0].email, "ahmed@noor-dental.ae");
  });

  test("an Arabic owner name does not invent a Latin guess", function () {
    const html = "<article><h2>أحمد المكتوم</h2><p>المالك</p><p>تواصل معنا</p></article>";
    const merged = email.mergeExtractions([email.extractFromHtml(html)], "noor-dental.ae");
    assert.strictEqual(merged.emailGuess, "");
    assert.strictEqual(merged.emailGuessStatus, "");
  });

  test("social links are captured and share buttons are ignored", function () {
    const html = [
      "<a href='https://www.linkedin.com/company/noor-dental/'>LinkedIn</a>",
      "<a href='https://www.instagram.com/noor.dental/'>Instagram</a>",
      "<a href='https://www.facebook.com/sharer.php?u=https://noor-dental.ae'>Share</a>",
      "<a href='https://www.facebook.com/noordental'>Facebook</a>",
      "<a href='https://wa.me/971501234567'>WhatsApp</a>"
    ].join("");
    const socials = email.extractSocials(html);
    assert.ok(socials.linkedin.indexOf("linkedin.com/company/noor-dental") !== -1);
    assert.ok(socials.instagram.indexOf("instagram.com/noor.dental") !== -1);
    assert.ok(socials.facebook.indexOf("facebook.com/noordental") !== -1);
    assert.ok(socials.facebook.indexOf("sharer") === -1);
    assert.ok(socials.whatsapp.indexOf("wa.me/971501234567") !== -1);
  });

  test("contact forms and booking links are detected without treating Facebook as booking", function () {
    const form = "<form action='/send'><input type='email' name='email'><textarea name='message'></textarea></form>";
    assert.strictEqual(email.hasContactForm(form), true);
    assert.strictEqual(email.hasContactForm("<p>Call us</p>"), false);
    assert.strictEqual(email.hasBookingLink("<a href='https://noor-dental.ae/book-online'>Book</a>"), true);
    assert.strictEqual(email.hasBookingLink("<a href='https://facebook.com/noordental'>Facebook</a>"), false);
  });

  test("extra pages stay on the same site and are capped", function () {
    const html = [
      "<a href='/team'>Our team</a>",
      "<a href='https://evil.example/contact'>Contact</a>",
      "<a href='/about-us'>About</a>",
      "<a href='https://www.noor-dental.ae/leadership'>Leadership</a>"
    ].join("");
    const pages = email.selectSubpages("https://noor-dental.ae/", html);
    assert.ok(pages.length <= 6);
    assert.ok(pages.some(function (url) { return url.indexOf("noor-dental.ae/team") !== -1; }));
    assert.ok(pages.some(function (url) { return url.indexOf("/about") !== -1; }));
    assert.ok(!pages.some(function (url) { return url.indexOf("evil.example") !== -1; }));
  });

  test("applying a website result never copies a guess into verified emails", function () {
    const lead = { socials: {} };
    email.applyWebsiteResult(lead, {
      websiteChecked: true,
      contentChecked: true,
      roleEmails: ["info@noor-dental.ae"],
      personEmails: [{ email: "fatima@noor-dental.ae", name: "Fatima Al Hashimi", title: "General Manager" }],
      emailGuess: "ahmed@noor-dental.ae",
      emailGuessStatus: "unverified",
      emailGuessName: "Ahmed Al Maktoum",
      emailGuessTitle: "Owner",
      socials: { linkedin: "", instagram: "", facebook: "", whatsapp: "https://wa.me/971501234567" },
      hasContactForm: true,
      hasBookingLink: false,
      siteStatus: "ok",
      siteMs: 800,
      finalUrl: "https://noor-dental.ae/"
    });
    assert.strictEqual(lead.email_guess_status, "unverified");
    assert.ok(lead.email.indexOf("ahmed@") === -1);
    assert.ok(lead.role_emails.indexOf("info@noor-dental.ae") !== -1);
    assert.strictEqual(lead.person_emails[0].title, "General Manager");
  });
};
