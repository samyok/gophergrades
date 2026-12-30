import test from "node:test";
import assert from "node:assert/strict";

test("no path on the site is proxied to another host", async () => {
  const { default: nextConfig } = await import("../next.config.js");
  const rewrites = (await nextConfig.rewrites?.()) ?? [];
  const rules = Array.isArray(rewrites)
    ? rewrites
    : [rewrites.beforeFiles, rewrites.afterFiles, rewrites.fallback].flat();

  assert.deepEqual(
    rules.filter((rule) => rule && /^https?:\/\//.test(rule.destination)),
    []
  );
});
