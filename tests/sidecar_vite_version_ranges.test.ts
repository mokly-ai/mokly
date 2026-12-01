import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

import semver from "semver";

import mokly from "../packages/mokly/package.json" with { type: "json" };
import { jsonObject } from "../packages/mokly/src/sidecar/config-json.js";
import { testedStorybookRange } from "../packages/mokly/src/sidecar/load-storybook-main.js";

const require = createRequire(import.meta.url);

function installedVersion(name: string): string {
  const manifest: unknown = require(`${name}/package.json`);
  assert.ok(jsonObject(manifest) && typeof manifest.version === "string");
  return manifest.version;
}

test("the installed Vite floor matches Mokly's Vite peer range", () => {
  assert.equal(
    installedVersion("vite-floor"),
    semver.minVersion(mokly.peerDependencies.vite)?.version,
  );
});

test("the installed Storybook version matches the tested range floor", () => {
  assert.equal(
    installedVersion("storybook"),
    semver.minVersion(testedStorybookRange)?.version,
  );
});
