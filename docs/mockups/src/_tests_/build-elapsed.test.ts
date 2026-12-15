import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parse } from "parse5";

import { builds } from "../fixtures/builds";

import { screenFile } from "./catalogue-paths";
import { attribute, byClass, label } from "./design-site-test-helpers";

/**
 * How long a build ran, on the build card's reference line: which sample
 * builds have no time, and the times two cards draw.
 */

test("only the builds no worker started have no time", () => {
  // The queued build waits for a worker, and the plan refusal ended when a
  // worker claimed it, before it started.
  assert.deepEqual(
    Object.entries(builds)
      .filter(([, build]) => build.elapsed === null)
      .map(([name]) => name)
      .sort(),
    ["plan", "queued"],
  );
});

test("a running and a published card draw their times as durations", () => {
  for (const [path, text, duration] of [
    ["product/viewer/standalone/build", "1:42", "PT102S"],
    ["product/viewer/standalone/build/published", "2:14", "PT134S"],
  ] as const) {
    const page = parse(
      readFileSync(screenFile(path, "desktop", "light"), "utf8"),
    );
    const [time, ...others] = byClass(page, "fo-build-elapsed");
    assert.ok(time && others.length === 0, path + " draws one time");
    assert.equal(label(time), text, path);
    assert.equal(attribute(time, "datetime"), duration, path);
  }
});
