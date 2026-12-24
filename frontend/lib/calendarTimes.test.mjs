import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

// icsFile.js is a plain content script, so load it the way the browser does.
const context = vm.createContext({});
vm.runInContext(
  readFileSync(
    new URL(
      "../../chrome-extension/calendar/utils/icsFile.js",
      import.meta.url
    ),
    "utf8"
  ),
  context
);

const TUESDAY = new Date(Date.UTC(2027, 0, 19));
const getTimes = (timeRange) => [...context.getTimes(timeRange, TUESDAY)];
// declared with const, so it is not a property of the context
const recurringGetTimes = vm.runInContext("recurringGetTimes", context);

const cases = [
  ["morning", "09:05 - 09:55 AM", "20270119T090500", "20270119T095500"],
  ["before noon", "11:15 - 11:55 AM", "20270119T111500", "20270119T115500"],
  ["across noon", "11:15 - 12:05 PM", "20270119T111500", "20270119T120500"],
  [
    "long across noon",
    "10:00 - 01:00 PM",
    "20270119T100000",
    "20270119T130000",
  ],
  [
    "starting at noon",
    "12:20 - 01:10 PM",
    "20270119T122000",
    "20270119T131000",
  ],
  ["afternoon", "01:25 - 02:15 PM", "20270119T132500", "20270119T141500"],
  ["early evening", "06:30 - 09:00 PM", "20270119T183000", "20270119T210000"],
  [
    "evening from 8 PM",
    "08:00 - 09:15 PM",
    "20270119T200000",
    "20270119T211500",
  ],
  ["late evening", "09:00 - 10:40 PM", "20270119T210000", "20270119T224000"],
  [
    "ending at midnight",
    "11:00 - 12:00 AM",
    "20270119T230000",
    "20270120T000000",
  ],
  ["across midnight", "11:00 - 12:30 AM", "20270119T230000", "20270120T003000"],
  [
    "starting at midnight",
    "12:00 - 01:00 AM",
    "20270119T000000",
    "20270119T010000",
  ],
];

for (const [name, timeRange, start, end] of cases) {
  test(`${name} class "${timeRange}" exports ${start} to ${end}`, () => {
    assert.deepEqual(getTimes(timeRange), [start, end]);
  });
}

test("a weekly class across midnight ends on the next day", () => {
  assert.deepEqual(
    [...recurringGetTimes("11:00 PM - 12:30 AM", TUESDAY)],
    ["20270119T230000", "20270120T003000"]
  );
});

test("a weekly evening class starts and ends on the same day", () => {
  assert.deepEqual(
    [...recurringGetTimes("08:00 PM - 09:15 PM", TUESDAY)],
    ["20270119T200000", "20270119T211500"]
  );
});
