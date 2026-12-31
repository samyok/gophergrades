import assert from "node:assert/strict";
import { test } from "node:test";
import { showTabTitle } from "./tabTitle.mjs";

// As much of a document as a tab title needs: a head holding <title> elements.
const makeDocument = () => {
  const head = [];
  const doc = {
    head: { appendChild: (el) => head.push(el) },
    createElement: (tagName) => ({
      tagName,
      textContent: "",
      replaceWith(el) {
        head[head.indexOf(this)] = el;
      },
    }),
    querySelector: (tagName) => head.find((el) => el.tagName === tagName),
    get title() {
      return doc.querySelector("title")?.textContent ?? "";
    },
  };
  return doc;
};

test("a document with no title gets one", () => {
  const doc = makeDocument();
  showTabTitle(doc, "csci 4041 - Search | Gopher Grades");
  assert.equal(doc.title, "csci 4041 - Search | Gopher Grades");
});

test("a translation of an earlier title does not replace the current one", () => {
  const doc = makeDocument();
  showTabTitle(doc, "csci 404 - Search | Gopher Grades");
  // the translator reads this title, and answers after the next one is shown
  const read = doc.querySelector("title");
  showTabTitle(doc, "csci 4041 - Search | Gopher Grades");
  read.textContent = "csci 404 - Buscar | Calificaciones de Gopher";

  assert.equal(doc.title, "csci 4041 - Search | Gopher Grades");
});
