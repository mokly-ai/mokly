// Preserve producer bytes, freeze the client time, and pack golden archives.
import assert from "node:assert/strict";
import { chmod, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { freezeEnvelope, sha256 } from "./mokly-fixture-normalize.mjs";
import { json } from "./mokly-fixture-runtime.mjs";
import {
  failureCode,
  planReceiver,
  testToken,
} from "./mokly-fixture-upload.mjs";

const markerPath = ".mokly-export-artifact";
const envelopePath = "mokly-upload.json";
const indexPath = "mokly-viewer/index.json";
const planOrder = [envelopePath, markerPath, indexPath];

/** Read the file entries of one gzip tar archive in order, refusing others. */
export async function readArchive(tar, body, label) {
  const files = new Map();
  await new Promise((resolve, reject) => {
    const parser = tar.list({
      strict: true,
      onReadEntry(entry) {
        assert.equal(
          entry.type,
          "File",
          `Non-file ${label} entry: ${entry.path}`,
        );
        assert(
          !files.has(entry.path),
          `Repeated ${label} entry: ${entry.path}`,
        );
        const chunks = [];
        files.set(entry.path, null);
        entry.on("data", (chunk) => chunks.push(chunk));
        entry.on("end", () => files.set(entry.path, Buffer.concat(chunks)));
      },
    });
    parser.on("error", reject);
    parser.on("end", resolve);
    parser.end(body);
  });
  return files;
}

async function readPlan(tar, body) {
  const files = await readArchive(tar, body, "Plan");
  assert.deepEqual([...files.keys()], planOrder, "Producer Plan order differs");
  return files;
}

/** List the regular files under one directory, sorted, refusing other kinds. */
export async function filePaths(directory, prefix = "") {
  const paths = [];
  for (const entry of await readdir(join(directory, prefix), {
    withFileTypes: true,
  })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) paths.push(...(await filePaths(directory, path)));
    else {
      assert(entry.isFile(), `Unexpected entry: ${path}`);
      paths.push(path);
    }
  }
  return paths.sort();
}

async function verifyExport(exported, plan) {
  const inventory = JSON.parse(plan.get(markerPath).toString("utf8"));
  const built = await json(join(exported, markerPath));
  assert.equal(inventory.schemaVersion, 3);
  assert.equal(built.schemaVersion, 3);
  assert.deepEqual(
    inventory.files.filter(({ path }) => path !== envelopePath),
    built.files,
    "Plan marker must declare the build export unchanged, plus the envelope",
  );
  assert.deepEqual(
    await filePaths(exported),
    [...built.files.map(({ path }) => path), markerPath].sort(),
  );
  assert.deepEqual(
    [...new Set(inventory.files.map(({ path }) => path))].sort(),
    [...built.files.map(({ path }) => path), envelopePath].sort(),
  );
  for (const entry of inventory.files) {
    const bytes =
      plan.get(entry.path) ?? (await readFile(join(exported, entry.path)));
    assert.equal(sha256(bytes), entry.sha256, `Digest differs: ${entry.path}`);
    assert.equal(bytes.length, entry.size, `Size differs: ${entry.path}`);
    if (entry.path !== envelopePath && plan.has(entry.path)) {
      assert(
        bytes.equals(await readFile(join(exported, entry.path))),
        `Plan bytes differ: ${entry.path}`,
      );
    }
  }
  for (const required of ["index.html", "404.html", envelopePath, indexPath]) {
    assert(
      inventory.files.some(({ path }) => path === required),
      `Missing declaration: ${required}`,
    );
  }
  return inventory;
}

/** Pack files as a portable archive with fixed modes, owners, and times. */
export async function pack(tar, cwd, file, paths) {
  for (const path of paths) await chmod(join(cwd, path), 0o644);
  await tar.create(
    {
      cwd,
      file,
      gzip: { mtime: 0 },
      portable: true,
      mtime: new Date(0),
      noDirRecurse: true,
    },
    paths,
  );
  return readFile(file);
}

export async function captureArtifacts(
  tar,
  runtime,
  checkout,
  workspaceVersion,
) {
  const exported = join(checkout, ".context/export");
  runtime.run(
    runtime.cli,
    ["build", "--strict", "--out", ".context/export", "--base", "HEAD~1"],
    checkout,
  );
  const receiver = await planReceiver(426);
  let plan;
  try {
    const result = await runtime.publish(
      checkout,
      receiver.endpoint,
      testToken,
    );
    assert.equal(failureCode(result), "upload-unsupported-version");
    assert.equal(result.builds, 1);
    receiver.verify(1);
    plan = await readPlan(tar, receiver.requests[0].body);
  } finally {
    await receiver.close();
  }
  freezeEnvelope(plan, workspaceVersion);
  const inventory = await verifyExport(exported, plan);
  const manifest = JSON.parse(plan.get(envelopePath).toString("utf8"));
  const index = JSON.parse(plan.get(indexPath).toString("utf8"));
  assert.equal(Object.keys(manifest).length, 10);
  assert.equal(manifest.branch, "fixture");
  assert.equal(manifest.pullRequest, null);
  assert.equal(manifest.configPath, "mokly.config.json");
  assert.deepEqual(manifest.repository, {
    host: "github.com",
    owner: "mokly-ai",
    name: "mokly-cloud",
  });
  assert.equal(
    manifest.headSha,
    runtime.run("git", ["rev-parse", "HEAD"], checkout),
  );
  assert.equal(
    manifest.baseSha,
    runtime.run("git", ["rev-parse", "HEAD~1"], checkout),
  );
  assert.equal(index.baseCommit, manifest.baseSha);
  assert.equal(index.base, manifest.baseRef);
  assert.equal(index.changesStatus, "ready");
  assert.match(
    index.comparisonUrl,
    /^mokly-viewer\/diffs\/generations\/[a-f0-9]{64}\/$/,
  );
  for (const { path } of inventory.files.filter(({ path }) =>
    path.startsWith("mokly-viewer/diffs/"),
  )) {
    assert(
      path.startsWith(index.comparisonUrl),
      `Wrong comparison generation: ${path}`,
    );
  }
  for (const [path, bytes] of plan)
    await writeFile(join(exported, path), bytes);
  const complete = await pack(
    tar,
    exported,
    join(checkout, "dogfood.tar.gz"),
    [...inventory.files.map(({ path }) => path), markerPath].sort(),
  );
  assert(
    complete.length < 640 * 1024,
    `Export exceeds 640 KiB: ${complete.length} bytes`,
  );
  return new Map([
    ["dogfood.tar.gz", complete],
    [
      "plan.tar.gz",
      await pack(tar, exported, join(checkout, "plan.tar.gz"), [
        ...plan.keys(),
      ]),
    ],
    [envelopePath, plan.get(envelopePath)],
    ["inventory.json", plan.get(markerPath)],
    ["index-v10.json", plan.get(indexPath)],
  ]);
}
