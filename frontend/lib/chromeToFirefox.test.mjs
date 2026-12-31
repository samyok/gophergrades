import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const script = fileURLToPath(
  new URL("../../bin/chrome-to-firefox.js", import.meta.url)
);

const webExtStub = `#!${process.execPath}
const fs = require("fs");
const path = require("path");
fs.appendFileSync(
  path.join(__dirname, "web-ext.log"),
  process.argv.slice(2).join(" ") + "\\n"
);
`;

// a stand-in npm that takes a moment, like the real install does
const npmStub = (succeeds) => `#!${process.execPath}
const fs = require("fs");
const path = require("path");
setTimeout(() => {
  if (!${succeeds}) {
    console.error("npm ERR! network unreachable");
    process.exit(1);
  }
  fs.writeFileSync(path.join(__dirname, "web-ext"), ${JSON.stringify(
    webExtStub
  )}, { mode: 0o755 });
}, 300);
`;

const runScript = async ({ webExtInstalled, installSucceeds = true }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chrome-to-firefox-"));
  const bin = path.join(dir, "bin");
  fs.mkdirSync(bin);
  fs.mkdirSync(path.join(dir, "chrome-extension"));
  fs.writeFileSync(path.join(bin, "npm"), npmStub(installSucceeds), {
    mode: 0o755,
  });
  if (webExtInstalled) {
    fs.writeFileSync(path.join(bin, "web-ext"), webExtStub, { mode: 0o755 });
  }

  try {
    // only the stand-ins are on the path, so a real web-ext is never found
    const { stdout } = await promisify(execFile)(process.execPath, [script], {
      cwd: dir,
      env: { PATH: bin },
    });
    const log = path.join(bin, "web-ext.log");
    const calls = fs.existsSync(log)
      ? fs.readFileSync(log, "utf8").trim().split("\n")
      : [];
    const manifest = JSON.parse(
      fs.readFileSync(path.join(dir, "firefox-extension/manifest.json"), "utf8")
    );
    return { stdout, calls, manifest };
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
};

const runCall =
  "run -s firefox-extension --start-url https://schedulebuilder.umn.edu";

test("starts web-ext once its install has finished", async () => {
  const { stdout, calls } = await runScript({ webExtInstalled: false });

  assert.deepEqual(calls, [runCall]);
  assert.ok(
    stdout.indexOf("Successfully installed web-ext") <
      stdout.indexOf("Successfully ran firefox-extension"),
    stdout
  );
  assert.doesNotMatch(stdout, /Failed to run firefox-extension/);
});

test("starts web-ext straight away when it is already installed", async () => {
  const { stdout, calls } = await runScript({ webExtInstalled: true });

  assert.deepEqual(calls, ["--version", runCall]);
  assert.doesNotMatch(stdout, /Installing/);
});

test("does not start web-ext when its install fails, and says why", async () => {
  const { stdout, calls } = await runScript({
    webExtInstalled: false,
    installSucceeds: false,
  });

  assert.deepEqual(calls, []);
  assert.match(stdout, /Failed to install web-ext/);
  assert.match(stdout, /network unreachable/);
  assert.doesNotMatch(stdout, /Failed to run firefox-extension/);
});

// Firefox has no identity.getAuthToken, so Google sign-in is hidden there and
// nothing in the Firefox build uses these; it warns about oauth2 on every load.
test("leaves the Chrome-only Google sign-in keys out of the Firefox manifest", async () => {
  const { manifest } = await runScript({ webExtInstalled: true });

  assert.equal("oauth2" in manifest, false);
  assert.equal("minimum_chrome_version" in manifest, false);
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.equal(manifest.browser_specific_settings.gecko.id, "firefox@umn.lol");
});
