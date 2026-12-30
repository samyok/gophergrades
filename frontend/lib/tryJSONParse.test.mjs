import assert from "node:assert/strict";
import { test } from "node:test";
import { tryJSONParse } from "./tryJSONParse.mjs";

test("a JSON column is returned parsed", () => {
  assert.deepEqual(tryJSONParse('{"A":12,"B":3}'), { A: 12, B: 3 });
  assert.deepEqual(tryJSONParse('["WI","HIS"]', []), ["WI", "HIS"]);
});

test("a JSON column is parsed once", (t) => {
  const parse = t.mock.method(JSON, "parse");
  tryJSONParse('{"A":12}');
  assert.equal(parse.mock.callCount(), 1);
});

test("a column holding a falsy JSON value gives the fallback", () => {
  assert.deepEqual(tryJSONParse("null", []), []);
  assert.equal(tryJSONParse("0"), undefined);
});

test("a column that is not JSON gives the fallback, or itself without one", () => {
  assert.deepEqual(tryJSONParse("not json", []), []);
  assert.equal(tryJSONParse("not json"), "not json");
});
