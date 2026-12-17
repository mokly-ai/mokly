import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { list } from "tar";
import { parse } from "yaml";

import {
  createPackageArchive,
  validatePackageReport,
} from "../scripts/release/archive.mjs";
import {
  readPackageManifest,
  validatePackageManifest,
} from "../scripts/release/manifest.mjs";
import { inspectPublishedDocs } from "../scripts/release/packed_docs.mjs";
import { inspectPackedManifest } from "../scripts/release/packed_manifest.mjs";
import { NATIVE_TARGETS } from "../scripts/release/targets.mjs";
import { releaseUpdates } from "../scripts/release/version_updates.mjs";

import { repositoryRoot } from "./helpers/fixture.js";

const SKILL = "skills/mokly/SKILL.md";

test("every native archive contains exactly its executable and package metadata", async () => {
  for (const {
    target,
    name,
    directory,
    executable,
    hasThirdPartyNotices,
  } of NATIVE_TARGETS) {
    const manifest = await readPackageManifest(
      path.join(repositoryRoot, directory),
    );
    const binary = `bin/${executable}`;
    const files = [binary, "package.json", "README.md", "LICENSE"].map(
      (path) => ({ path, size: 1 }),
    );
    const withNotices = [...files, { path: "THIRD-PARTY-NOTICES", size: 1 }];
    const report = {
      name,
      version: manifest.version,
      filename: `mokly-native-${target}-${manifest.version}.tgz`,
      integrity: "sha512-fixture",
      shasum: "a".repeat(40),
      files: hasThirdPartyNotices ? withNotices : files,
    };
    validatePackageReport(report, name);
    assert.throws(
      () =>
        validatePackageReport(
          { ...report, files: hasThirdPartyNotices ? files : withNotices },
          name,
        ),
      /must contain exactly/,
      `${name} accepted the wrong notice inventory`,
    );
    for (const changed of [
      {
        ...report,
        files: report.files.filter((file) => !file.path.startsWith("bin/")),
      },
      { ...report, files: [...report.files, { path: "bin/other", size: 1 }] },
      {
        ...report,
        files: [...report.files, { path: "src/private.rs", size: 1 }],
      },
    ])
      assert.throws(() => validatePackageReport(changed, name));
    validatePackageManifest(manifest, name);
    for (const changed of [
      { ...manifest, cpu: ["unsupported"] },
      { ...manifest, os: ["unsupported"] },
      { ...manifest, files: ["bin"] },
      ...(hasThirdPartyNotices ? [{ ...manifest, files: [binary] }] : []),
    ])
      assert.throws(
        () => validatePackageManifest(changed, name),
        { code: "ERR_ASSERTION" },
        `${name} accepted invalid metadata ${JSON.stringify(changed)}`,
      );
  }
});

test("the CLI archive requires its shim, sidecar, authoring, schema and packaged docs", async () => {
  const manifest = JSON.parse(
    await fs.readFile(
      path.join(repositoryRoot, "packages/mokly/package.json"),
      "utf8",
    ),
  );
  validatePackageManifest(manifest, manifest.name);
  for (const mutate of [
    { dependencies: { ...manifest.dependencies, "@mokly/viewer": "^0.6.0" } },
    {
      optionalDependencies: {
        ...manifest.optionalDependencies,
        "@mokly/native-darwin-x64": "0.0.1",
      },
    },
    {
      optionalDependencies: {
        ...manifest.optionalDependencies,
        "@mokly/native-linux-x64-gnu": "file:../native-linux-x64-gnu",
      },
    },
    { bin: { mokly: "./dist/old.js" } },
  ])
    assert.throws(() =>
      validatePackageManifest({ ...manifest, ...mutate }, manifest.name),
    );
});

test("the built CLI archive requires its runtime, documentation and versioned skill", async (t) => {
  const context = path.join(repositoryRoot, ".context");
  await fs.mkdir(context, { recursive: true });
  const destination = await fs.mkdtemp(path.join(context, "cli-pack-"));
  t.after(() => fs.rm(destination, { recursive: true, force: true }));
  const { archivePath, report } = await createPackageArchive(
    path.join(repositoryRoot, "packages/mokly"),
    destination,
    "@mokly/mokly",
    { ignoreScripts: true },
  );
  await inspectPublishedDocs(archivePath, repositoryRoot);
  const manifest = await inspectPackedManifest(archivePath, report);
  const skill: Buffer[] = [];
  await list({
    file: archivePath,
    onReadEntry(entry) {
      if (entry.path === `package/${SKILL}`)
        entry.on("data", (chunk: Buffer) => skill.push(chunk));
    },
  });
  assert.equal(
    skillVersion(Buffer.concat(skill).toString("utf8")),
    manifest.version,
  );
  for (const missing of [
    "CHANGELOG.md",
    "docs/protocol/fixtures/upload-plan-v1.json",
    "docs/protocol/fixtures/export-ownership-v3.json",
    "bin/mokly.mjs",
    "dist/sidecar.js",
    "dist/sidecar/postcss-preload.cjs",
    "dist/index.d.ts",
    "config.schema.json",
    "docs/guides/start/install.md",
    SKILL,
  ]) {
    assert.throws(
      () =>
        validatePackageReport(
          {
            ...report,
            files: report.files.filter(({ path }) => path !== missing),
          },
          report.name,
        ),
      /missing/,
    );
  }
  for (const added of [
    "src/sidecar.ts",
    "tests/fixture.js",
    "dist/sidecar/unrelated.cjs",
    "skills/other/SKILL.md",
  ])
    assert.throws(
      () =>
        validatePackageReport(
          { ...report, files: [...report.files, { path: added, size: 1 }] },
          report.name,
        ),
      /non-allowlisted/,
    );
});

test("the root release updates the agent skill stamp with the CLI package version", async () => {
  const updates = await releaseUpdates(
    repositoryRoot,
    [SKILL],
    { ".": "0.15.0" },
    ["."],
  );
  const manifest: unknown = JSON.parse(
    updates.get("packages/mokly/package.json") ?? "null",
  );
  assert.ok(manifest && typeof manifest === "object" && "version" in manifest);
  assert.equal(manifest.version, "0.16.0");
  assert.equal(skillVersion(updates.get(SKILL) ?? ""), manifest.version);
});

function skillVersion(content: string): unknown {
  const [, frontmatter, body] = content.split(/^---\r?$/m, 3);
  assert.ok(
    frontmatter && body,
    "the packaged skill must have frontmatter and a body",
  );
  const data: unknown = parse(frontmatter);
  assert.ok(data && typeof data === "object" && "metadata" in data);
  const { metadata } = data;
  assert.ok(metadata && typeof metadata === "object" && "version" in metadata);
  return metadata.version;
}
