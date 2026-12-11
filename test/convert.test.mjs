import assert from "node:assert/strict";
import test from "node:test";

import { toCsv } from "../js/convert.mjs";

test("a comma in a column name stays one header field", () => {
  const csv = toCsv([{ "a,b": "1", c: "x" }]);
  assert.equal(csv.split("\n")[0], '"a,b",c');
});
