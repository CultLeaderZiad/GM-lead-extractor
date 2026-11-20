const fs = require("fs");
const path = require("path");

module.exports = function (harness) {
  const test = harness.test;
  const assert = harness.assert;
  const root = path.join(__dirname, "..");

  test("the manifest is MV3 and only references local files", function () {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
    assert.strictEqual(manifest.manifest_version, 3);
    assert.deepStrictEqual(manifest.permissions.sort(), ["scripting", "storage", "tabs"]);
    assert.ok(!manifest.permissions.includes("notifications"));
    assert.ok(fs.existsSync(path.join(root, manifest.background.service_worker)));
    manifest.content_scripts.forEach(function (entry) {
      entry.js.forEach(function (file) {
        assert.ok(fs.existsSync(path.join(root, file)), file);
      });
      assert.ok(entry.matches.some(function (pattern) { return pattern.indexOf("google.com/maps") !== -1; }));
      assert.ok(entry.matches.some(function (pattern) { return pattern.indexOf("google.ae") !== -1 || pattern.indexOf("google.com.sa") !== -1; }));
    });
    const popup = fs.readFileSync(path.join(root, "popup.html"), "utf8");
    assert.ok(!/src\s*=\s*["']https?:/i.test(popup));
    assert.ok(!/fonts\.googleapis|google-analytics|googletagmanager/i.test(popup));
    ["lib/phone.js", "lib/site.js", "lib/email.js", "lib/scoring.js", "ui.js"].forEach(function (file) {
      assert.ok(popup.indexOf(file) !== -1, file);
    });
  });
};
