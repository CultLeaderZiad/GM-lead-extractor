require("../lib/config.js");

module.exports = function (harness) {
  const test = harness.test;
  const assert = harness.assert;
  const niches = LeadConfig.get().niches;
  const original = require("../sources/niches-original.json");

  test("hot group is first and the original 58 search terms are all present once", function () {
    assert.strictEqual(niches.groups[0].id, "hot");
    assert.ok(niches.groups[0].niches.length >= 9);
    const values = [];
    original.groups.forEach(function (group) {
      group.niches.forEach(function (item) { values.push(item.value.toLowerCase()); });
    });
    const have = new Set();
    const ids = new Set();
    niches.groups.forEach(function (group) {
      group.niches.forEach(function (item) {
        assert.ok(!ids.has(item.id), item.id);
        ids.add(item.id);
        have.add(item.label_en.toLowerCase());
        item.search_terms_en.forEach(function (term) { have.add(term.toLowerCase()); });
      });
    });
    values.forEach(function (value) {
      assert.ok(have.has(value), value);
    });
    assert.ok(niches.counts.total >= 2000);
    const labels = niches.groups.map(function (group) { return group.label_en; });
    ["Legal & Financial", "Home & Garden", "Construction & Contractors", "Food & Dining", "Sports & Recreation"].forEach(function (name) {
      assert.ok(labels.indexOf(name) !== -1, name);
    });
  });

  test("config files are the only place lists live", function () {
    const fs = require("fs");
    const path = require("path");
    ["phone.js", "scoring.js", "dedupe.js"].forEach(function (file) {
      const text = fs.readFileSync(path.join(__dirname, "..", "lib", file), "utf8");
      assert.ok(!/nationalLengths\s*:/.test(text), file);
      assert.ok(!/WEIGHTS\s*=\s*\{/.test(text), file);
    });
    const popup = fs.readFileSync(path.join(__dirname, "..", "popup.html"), "utf8");
    assert.ok(!/<select id="niche"/.test(popup));
  });
};
