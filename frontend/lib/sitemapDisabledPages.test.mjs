import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import { disabledPages } from "./disabledPages.mjs";
import { EVERY_INSTRUCTOR_SQL } from "./instructorQueries.mjs";
import { isDisabledUrl, profUrl } from "./sitemapUrls.mjs";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

const everyInstructor = () =>
  new Promise((resolve, reject) => {
    db.all(EVERY_INSTRUCTOR_SQL, (err, rows) =>
      err ? reject(err) : resolve(rows)
    );
  });

test("the sitemap leaves out exactly the disabled instructor pages", async () => {
  const instructors = await everyInstructor();
  const disabledInstructors = instructors.filter(({ id }) =>
    disabledPages.includes(`/inst/${id}`)
  );
  assert.notEqual(disabledInstructors.length, 0);

  const listed = instructors.map(profUrl).filter((url) => !isDisabledUrl(url));

  assert.equal(listed.length, instructors.length - disabledInstructors.length);
  disabledInstructors.forEach((instructor) =>
    assert.ok(!listed.includes(profUrl(instructor)))
  );
});

test("a page whose address only starts like a disabled one stays listed", () => {
  const [page] = disabledPages;

  assert.equal(isDisabledUrl(`https://umn.lol${page}`), true);
  assert.equal(
    isDisabledUrl(`https://umn.lol${page}/unknown-instructor`),
    true
  );
  assert.equal(isDisabledUrl(`https://umn.lol${page}0/goldy-gopher`), false);
});
