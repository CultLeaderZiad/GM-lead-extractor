const harness = require("./harness");

require("./phone.test")(harness);
require("./email.test")(harness);
require("./scoring.test")(harness);
require("./manifest.test")(harness);

harness.finish();
