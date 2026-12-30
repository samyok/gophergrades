import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import {
  detectExtensionBrowser,
  EXTENSION_BROWSERS,
  extensionBannerDisplay,
  extensionBrowserScript,
  TOUCH_ONLY_QUERY,
} from "./extensionBrowser.mjs";
import { hideInPrint } from "./printStyles.mjs";

const EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
const EDGE_LEGACY =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/70.0.3538.102 Safari/537.36 Edge/18.19582";
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const FIREFOX =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";
const CHROME_LINUX =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";

test("Edge is detected as Edge even though its user agent contains Chrome", () => {
  assert.equal(detectExtensionBrowser(EDGE), "edge");
  assert.equal(detectExtensionBrowser(EDGE_LEGACY), "edge");
});

test("Chrome is detected as Chrome", () => {
  assert.equal(detectExtensionBrowser(CHROME), "chrome");
});

test("Firefox is detected as Firefox", () => {
  assert.equal(detectExtensionBrowser(FIREFOX), "firefox");
});

test("other Chromium desktop browsers install from the Chrome store", () => {
  assert.equal(detectExtensionBrowser(CHROME_LINUX), "chrome");
});

test("other browsers are not matched", () => {
  assert.equal(detectExtensionBrowser(SAFARI), null);
});

const MOBILE = {
  "Safari on iPhone":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  "Chrome on iPhone":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  "Safari on iPad":
    "Mozilla/5.0 (iPad; CPU OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.7 Mobile/15E148 Safari/604.1",
  "Chrome on Android":
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  "Chrome on an Android tablet":
    "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Edge on Android":
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.0.0",
  "Edge on iPhone":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/131.0.2903.68 Mobile/15E148 Safari/605.1.15",
  "Firefox on Android":
    "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0",
  "Samsung Internet":
    "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36",
};

Object.entries(MOBILE).forEach(([name, userAgent]) => {
  test(`${name} cannot install the extension`, () => {
    assert.equal(detectExtensionBrowser(userAgent), null);
  });
});

test("a phone asking for the desktop site cannot install the extension", () => {
  // Android Chrome's "Desktop site" sends a desktop Linux user agent
  assert.equal(detectExtensionBrowser(CHROME_LINUX, true), null);
  assert.equal(detectExtensionBrowser(CHROME_LINUX, false), "chrome");
});

test("a touch-only Windows tablet can still install the extension", () => {
  assert.equal(detectExtensionBrowser(CHROME, true), "chrome");
  assert.equal(detectExtensionBrowser(EDGE, true), "edge");
  assert.equal(detectExtensionBrowser(FIREFOX, true), "firefox");
});

// Runs the inlined script as a browser would; the browser it names on <html>.
const namedByScript = (userAgent, isTouchOnly) => {
  const attributes = {};
  runInNewContext(extensionBrowserScript, {
    navigator: { userAgent },
    matchMedia: (query) => ({
      matches: query === TOUCH_ONLY_QUERY && isTouchOnly,
    }),
    document: {
      documentElement: {
        setAttribute: (name, value) => {
          attributes[name] = value;
        },
      },
    },
  });
  return attributes["data-extension-browser"] ?? null;
};

test("the inlined script names the same browser as detectExtensionBrowser", () => {
  [EDGE, EDGE_LEGACY, CHROME, FIREFOX, CHROME_LINUX, SAFARI]
    .concat(Object.values(MOBILE))
    .forEach((userAgent) => {
      [false, true].forEach((isTouchOnly) => {
        assert.equal(
          namedByScript(userAgent, isTouchOnly),
          detectExtensionBrowser(userAgent, isTouchOnly),
          userAgent
        );
      });
    });
  assert.equal(namedByScript(FIREFOX, false), "firefox");
  assert.equal(namedByScript(SAFARI, false), null);
});

test("every detectable browser has a banner", () => {
  [EDGE, CHROME, FIREFOX].forEach((userAgent) => {
    assert.ok(EXTENSION_BROWSERS.includes(detectExtensionBrowser(userAgent)));
  });
});

test("the banner shown for a browser is hidden in print", () => {
  const styles = extensionBannerDisplay("chrome", "flex");
  assert.equal(styles.display, "none");
  assert.deepEqual(styles['html[data-extension-browser="chrome"] &'], {
    display: "flex",
    ...hideInPrint,
  });
});
