import assert from "node:assert/strict";
import { test } from "node:test";
import { detectExtensionBrowser } from "./extensionBrowser.mjs";

const EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
const EDGE_ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.0.0";
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const FIREFOX =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";
const SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";

test("Edge is detected as Edge even though its user agent contains Chrome", () => {
  assert.equal(detectExtensionBrowser(EDGE), "edge");
  assert.equal(detectExtensionBrowser(EDGE_ANDROID), "edge");
});

test("Chrome is detected as Chrome", () => {
  assert.equal(detectExtensionBrowser(CHROME), "chrome");
});

test("Firefox is detected as Firefox", () => {
  assert.equal(detectExtensionBrowser(FIREFOX), "firefox");
});

test("other browsers are not matched", () => {
  assert.equal(detectExtensionBrowser(SAFARI), null);
});
