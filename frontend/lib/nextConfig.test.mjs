import test from "node:test";
import assert from "node:assert/strict";

test("/stats is not rewritten to the retired analytics dashboard", async () => {
  const { default: nextConfig } = await import("../next.config.js");
  const rewrites = (await nextConfig.rewrites?.()) ?? [];
  const rules = Array.isArray(rewrites)
    ? rewrites
    : [rewrites.beforeFiles, rewrites.afterFiles, rewrites.fallback].flat();

  assert.deepEqual(
    rules.filter((rule) => rule?.source.startsWith("/stats")),
    []
  );
});
