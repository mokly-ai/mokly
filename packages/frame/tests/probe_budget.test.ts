import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

test("the built probe stays within the publication budget", async () => {
  const probe = await fs.readFile(
    path.resolve(import.meta.dirname, "../dist/browser/frame-probe.js"),
  );
  assert.ok(
    probe.length <= 29_184,
    `Probe exceeds 29,184-byte budget: ${probe.length} bytes`,
  );
});
