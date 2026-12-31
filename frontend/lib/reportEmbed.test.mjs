import assert from "node:assert/strict";
import { test } from "node:test";
import { reportEmbed } from "./reportEmbed.mjs";

const report = (url) => ({ url, email: "goldy", source: "website" });

test("a short URL keeps its title and reporter line", () => {
  assert.deepEqual(reportEmbed(report("/class/CSCI9999")), {
    title: "Missing URL: https://umn.lol/class/CSCI9999",
    description: "Reported by goldy@umn.edu on the website",
  });
});

test("a missing email and source are reported as unknown", () => {
  assert.equal(
    reportEmbed({ url: "/nope" }).description,
    "Reported by unknown on the ??"
  );
});

test("the placeholder older pages send is not signed as an address", () => {
  assert.equal(
    reportEmbed({ url: "/nope", email: "unknown", source: "extension" })
      .description,
    "Reported by unknown on the extension"
  );
});

test("a URL too long for the title is cut there and kept in the description", () => {
  const url = `/404?fbclid=${"a".repeat(300)}`;
  const { title, description } = reportEmbed(report(url));

  assert.equal(title.length, 256);
  assert.ok(title.endsWith("…"));
  assert.equal(
    description,
    `Reported by goldy@umn.edu on the website\nhttps://umn.lol${url}`
  );
});

test("the description never exceeds Discord's limit", () => {
  const { title, description } = reportEmbed(report(`/${"a".repeat(10000)}`));

  assert.equal(title.length, 256);
  assert.equal(description.length, 4096);
});

test("a body that is not a report is rejected", () => {
  [null, undefined, "text", 42, [], {}, { url: "" }, { url: { a: 1 } }].forEach(
    (body) => assert.equal(reportEmbed(body), null)
  );
});

test("a problem with a page is named in the title and description", () => {
  assert.deepEqual(
    reportEmbed({ url: "/inst/1822", source: "website", problem: "rating" }),
    {
      title: "Problem reported: https://umn.lol/inst/1822",
      description:
        "Wrong Rate My Professors rating\nReported by unknown on the website",
    }
  );
});

test("a problem that is not on the list is rejected", () => {
  ["", "toString", "@everyone", 42, null, ["rating"]].forEach((problem) =>
    assert.equal(reportEmbed({ url: "/inst/1822", problem }), null)
  );
});
