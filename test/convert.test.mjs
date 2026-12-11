import assert from "node:assert/strict";
import test from "node:test";

import { toCsv, toTomlSimple } from "../js/convert.mjs";

test("a comma in a column name stays one header field", () => {
  const csv = toCsv([{ "a,b": "1", c: "x" }]);
  assert.equal(csv.split("\n")[0], '"a,b",c');
});

test("a nested object keeps its parent table name", () => {
  const toml = toTomlSimple({ a: { b: { c: 1 } } });
  assert.equal(toml, "[a.b]\nc = 1");
});

test("an array of numbers stays a TOML array", () => {
  assert.equal(toTomlSimple({ tags: [1, 2] }), "tags = [1, 2]");
});
