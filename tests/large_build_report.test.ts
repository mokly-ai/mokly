import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { AcceptanceBuild } from "../scripts/large/acceptance_build.js";
import { benchmark } from "../scripts/large/benchmark.js";
import { fixtureCacheHome } from "../scripts/large/fixture_cache.js";

import { object } from "./helpers/json_record.js";
import {
  fakeCacheNamespace,
  largeFixtureWithCli,
} from "./helpers/large_fake_cli.js";

test("cold and warm build reports keep options, CLI flags, input spans, and cache directories", async (t) => {
  const { fixture } = await largeFixtureWithCli(
    t,
    "large-build-report",
    `const renders = path.join(cacheDirectory, 'renders');
const files = fs.existsSync(renders) ? fs.readdirSync(renders) : [];
const before = Object.fromEntries(files.map(file => [file, fs.readFileSync(path.join(renders, file), 'utf8')]));
fs.appendFileSync('.context/builds.jsonl', JSON.stringify({args: process.argv.slice(2), before}) + '\\n');
fs.mkdirSync(renders, { recursive: true });
fs.writeFileSync(path.join(renders, 'new-render'), 'rendered document');
for (const event of ['start', 'end']) {
  process.stderr.write('[mokly:timing] '+JSON.stringify({
    schemaVersion: 1, role: 'core', pid: process.pid, id: 1,
    stage: 'output.fingerprint', event,
    ...(event === 'end' ? {status:'ok',inputPaths:7,retainedBytes:42} : {})
  })+'\\n');
}`,
  );
  const { root } = fixture;
  const namespace = fakeCacheNamespace(await fixtureCacheHome(root));
  const renders = path.join(namespace, "renders");
  const builds = path.join(root, ".context/builds.jsonl");
  const acceptanceBuild: AcceptanceBuild = {
    profile: "release",
    target: "test-target",
    binarySha256: "a".repeat(64),
    sourceCommit: "test-commit",
    sourceTree: "test-tree",
    dirty: false,
  };
  let acceptanceCalls = 0;
  for (const options of [
    {},
    { buildChanges: false, buildDeadlineMs: 420_000 },
  ]) {
    await fs.mkdir(renders, { recursive: true });
    await fs.writeFile(path.join(renders, "prior-render"), "stored document");
    await fs.writeFile(builds, "");
    const report = await benchmark(fixture, ["build"], 1, {
      ...options,
      acceptanceForFixture: async (input) => {
        acceptanceCalls++;
        assert.equal(input.root, root);
        return acceptanceBuild;
      },
    });
    const stored: unknown = JSON.parse(
      await fs.readFile(path.join(root, ".context/measurements.json"), "utf8"),
    );
    assert.deepEqual(stored, report);
    assert.equal(report.buildChanges, options.buildChanges ?? true);
    assert.equal(report.buildDeadlineMs, options.buildDeadlineMs ?? 300_000);
    const observations = (await fs.readFile(builds, "utf8"))
      .trimEnd()
      .split("\n")
      .map((line) => object(JSON.parse(line)));
    assert.deepEqual(
      observations.map(({ before }) => before),
      [{}, { "new-render": "rendered document" }],
      "the cold build starts empty and the warm build keeps its entry",
    );
    for (const { args } of observations) {
      assert.ok(Array.isArray(args));
      assert.equal(args[0], "build");
      assert.equal(
        args.includes("--no-changes"),
        options.buildChanges === false,
      );
      if (options.buildChanges === false) {
        assert.equal(args.includes("--base"), false);
      } else {
        const baseIndex = args.indexOf("--base");
        assert.notEqual(baseIndex, -1);
        assert.equal(args[baseIndex + 1], "test");
      }
    }
    const results = report.results.map(object);
    assert.equal(results.length, 2);
    assert.deepEqual(
      results.map((result) => result.state),
      ["cold", "warm"],
    );
    for (const measured of results) {
      assert.ok(measured && "status" in measured && "inputProfile" in measured);
      assert.equal(measured.status, "measured");
      assert.ok("acceptanceBuild" in measured);
      assert.deepEqual(measured.acceptanceBuild, acceptanceBuild);
      assert.equal(measured.cacheDirectory, namespace);
      const profile = measured.inputProfile;
      assert.ok(
        profile &&
          typeof profile === "object" &&
          "spans" in profile &&
          Array.isArray(profile.spans),
      );
      const spans = profile.spans;
      assert.equal(spans.length, 1);
      assert.equal(spans[0].stage, "output.fingerprint");
      assert.equal(spans[0].status, "ok");
      assert.equal(spans[0].inputPaths, 7);
      assert.equal(spans[0].retainedSourceBytes, 42);
    }
  }
  assert.equal(acceptanceCalls, 2);
});
