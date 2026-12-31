import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const extensionScript = (path) =>
  readFileSync(
    new URL(`../../chrome-extension/${path}`, import.meta.url),
    "utf8"
  );

// Runs the extension's download with a stub page and returns what the browser
// was handed: the file and the link that was clicked to save it.
const download = (contents) => {
  const saved = {};
  const link = {
    click: () => {
      saved.name = link.download;
    },
  };
  const context = vm.createContext({
    Blob,
    document: { createElement: () => link },
    URL: {
      createObjectURL: (file) => {
        saved.file = file;
        return "blob:cal";
      },
      revokeObjectURL: () => {},
    },
  });
  ["calendar/utils/date.js", "calendar/utils/icsFile.js"].forEach((path) =>
    vm.runInContext(extensionScript(path), context)
  );
  vm.runInContext("fileDownload", context)(contents);
  return saved;
};

test("the calendar download is a text/calendar file named cal.ics", async () => {
  const contents = "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n";
  const { file, name } = download(contents);
  assert.equal(file.type, "text/calendar");
  assert.equal(name, "cal.ics");
  assert.equal(await file.text(), contents);
});
