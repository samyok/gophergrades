import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogLink } from "./catalogLink.mjs";

test("a link to the retired catalog is treated as no link", () => {
  assert.equal(
    catalogLink(
      "https://onestop2.umn.edu/pcas/viewCatalogCourse.do?courseId=002070"
    ),
    null
  );
});

test("a link to the current catalog is kept", () => {
  const current = "https://umtc.catalog.prod.coursedog.com/courses/0020701";
  assert.equal(catalogLink(current), current);
});

test("a class without a catalog link has none", () => {
  assert.equal(catalogLink(null), null);
  assert.equal(catalogLink(""), null);
});
