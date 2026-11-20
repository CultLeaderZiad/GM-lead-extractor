require("../lib/config.js");
require("../lib/phone.js");
const dedupe = require("../lib/dedupe.js");

module.exports = function (harness) {
  const test = harness.test;
  const assert = harness.assert;

  function lead(extra) {
    return Object.assign({
      name: "Key Car Rental",
      profile: "https://www.google.com/maps/place/Key/@21.5,39.2,17z/data=!4m6!1s0x15c3d:0xabc!19sChIJexamplekey",
      phone_e164: "",
      phone_raw: "8001244444",
      phone: "8001244444",
      website: "-",
      socials: {},
      role_emails: [],
      person_emails: []
    }, extra);
  }

  test("sponsored and organic place URLs collapse, and an 800 number still matches", function () {
    const organic = lead({
      profile: "https://www.google.com/maps/place/Key/@21.54,39.17,17z/data=!3m1!4b1!4m6!3m5!1s0x15c3d:0x2a!8m2!3d21.54!4d39.17!19sChIJsameplace"
    });
    const sponsored = lead({
      name: "Key Car Rental - Al Rawdah",
      profile: "https://www.google.com/maps/place/Key/@21.54,39.17,15z/data=!4m2!3m1!1s0x15c3d:0x2a!19sChIJsameplace",
      phone_raw: "800 124 4444"
    });
    const merged = dedupe.cluster([organic, sponsored]);
    assert.strictEqual(merged.length, 1);
    assert.ok(merged[0].merged_from.length >= 2);
    assert.strictEqual(dedupe.audit(merged).length, 0);
  });

  test("name variants merge only when they are close", function () {
    const a = lead({
      name: "Key Car Rental",
      profile: "https://www.google.com/maps/place/A/@21.50,39.20,17z/data=!3d21.50!4d39.20",
      phone_raw: "",
      phone: "-"
    });
    const b = lead({
      name: "Key rental Car",
      profile: "https://www.google.com/maps/place/B/@21.501,39.201,17z/data=!3d21.501!4d39.201",
      phone_raw: "",
      phone: "-"
    });
    const far = lead({
      name: "Key Car Rental",
      profile: "https://www.google.com/maps/place/C/@21.70,39.40,17z/data=!3d21.70!4d39.40",
      phone_raw: "0551112233",
      phone: "0551112233"
    });
    assert.strictEqual(dedupe.cluster([a, b]).length, 1);
    assert.strictEqual(dedupe.cluster([a, far]).length, 2);
  });

  test("legal suffixes and Arabic transliteration can match", function () {
    const en = lead({
      name: "KEY CAR RENTAL LLC",
      profile: "https://www.google.com/maps/place/D/@21.5,39.2,17z/data=!3d21.50!4d39.20",
      phone_raw: "",
      phone: "-"
    });
    const ar = lead({
      name: "كي تاجير سيارات",
      profile: "https://www.google.com/maps/place/E/@21.501,39.201,17z/data=!3d21.501!4d39.201",
      phone_raw: "",
      phone: "-"
    });
    assert.strictEqual(dedupe.cluster([en, ar]).length, 1);
  });

  test("a merge keeps emails and socials from both records", function () {
    const first = lead({ role_emails: ["info@key.sa"], socials: { instagram: "https://instagram.com/key" } });
    const second = lead({
      role_emails: ["sales@key.sa"],
      person_emails: [{ email: "ahmed@key.sa", name: "Ahmed", title: "Owner" }],
      socials: { whatsapp: "https://wa.me/966500000000" },
      website: "https://key.sa"
    });
    const merged = dedupe.cluster([first, second])[0];
    assert.ok(merged.role_emails.indexOf("info@key.sa") !== -1);
    assert.ok(merged.role_emails.indexOf("sales@key.sa") !== -1);
    assert.strictEqual(merged.person_emails[0].email, "ahmed@key.sa");
    assert.strictEqual(merged.socials.instagram, "https://instagram.com/key");
    assert.strictEqual(merged.socials.whatsapp, "https://wa.me/966500000000");
    assert.strictEqual(merged.website, "https://key.sa");
  });

  test("branches stay apart when collapse is off", function () {
    LeadConfig.setOverlay({ dedupe: { collapse_branches: false } });
    const a = lead({ profile: "https://www.google.com/maps/place/A/@21.5,39.2,17z/data=!3d21.50!4d39.20", phone_e164: "+9668001244444", phone_raw: "8001244444" });
    const b = lead({ name: "Key Car Rental Jeddah", profile: "https://www.google.com/maps/place/B/@21.8,39.5,17z/data=!3d21.80!4d39.50", phone_e164: "+9668001244444", phone_raw: "8001244444" });
    const rows = dedupe.cluster([a, b]);
    assert.strictEqual(rows.length, 2);
    LeadConfig.setOverlay({});
  });
};
