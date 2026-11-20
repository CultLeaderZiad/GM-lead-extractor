const assert = require("assert");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("ok  " + name);
  } catch (err) {
    failed += 1;
    console.error("FAIL  " + name);
    console.error(err && err.stack ? err.stack : err);
  }
}

function finish() {
  console.log("\n" + passed + " passed, " + failed + " failed");
  if (failed) process.exit(1);
}

module.exports = { test: test, assert: assert, finish: finish };
