import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { parseShardArgument } from "../../scripts/verification/browser-shard.mjs";
import { childEnvironment } from "../../scripts/verification/child-environment.mjs";
import {
  readSourceTree,
  validateFingerprint,
} from "../../scripts/verification/source-tree.mjs";

/**
 * Attempt every assigned cloud suite of one Testbox worker and report each
 * failure. The worker checks the source fingerprint, installs the root
 * lockfile and Chromium, then runs `cargo RUNNER check --executor local
 * --suite SUITE` for each suite in order.
 *
 * @param {object} worker
 * @param {string} worker.runner The Cargo alias of the task runner.
 * @param {string[]} worker.args `--expect FINGERPRINT --suites LIST`, then an
 *   optional `--shard INDEX/TOTAL`.
 * @param {string[]} worker.sharded The suites that accept a shard, one at a time.
 * @param {string[]} worker.electron The suites that need the Electron binary.
 * @returns {Promise<number>} 0 when every suite passed, else 1.
 */
export async function runCloudWorker({ runner, args, sharded, electron }) {
  assert(
    args.length === 4 || args.length === 6,
    "Expected --expect FINGERPRINT --suites LIST [--shard INDEX/TOTAL]",
  );
  assert.equal(args[0], "--expect");
  assert.equal(args[2], "--suites");
  const fingerprint = validateFingerprint(args[1]);
  assert.equal(
    await readSourceTree(process.cwd()),
    fingerprint,
    "Cloud worker source tree differs",
  );
  const suites = args[3].split(",");
  assert(
    suites.length > 0 && suites.every((suite) => /^[a-z][a-z-]*$/.test(suite)),
    "Invalid cloud suite list",
  );
  assert.equal(new Set(suites).size, suites.length, "Duplicate cloud suite");
  const shard = parseShardArgument(args.slice(4));
  if (shard) {
    assert(
      suites.length === 1 && sharded.includes(suites[0]),
      `Only one of ${sharded.join(", ") || "no suite"} accepts a shard`,
    );
  }
  const env = childEnvironment(process.env);
  assert(
    env.MOKLY_CLOUD_NODE_BIN,
    "Testbox must supply the cloud Node installation in MOKLY_CLOUD_NODE_BIN",
  );
  env.PATH = `${env.MOKLY_CLOUD_NODE_BIN}${path.delimiter}${env.PATH}`;
  if (suites.some((suite) => electron.includes(suite)))
    delete env.ELECTRON_SKIP_BINARY_DOWNLOAD;
  else env.ELECTRON_SKIP_BINARY_DOWNLOAD = "1";
  for (const name of [
    "BLACKSMITH_ORG_TOKEN",
    "GITHUB_SHA",
    "GITHUB_ACTIONS",
    "CI",
  ])
    delete env[name];

  async function run(program, commandArgs) {
    return await new Promise((resolve, reject) => {
      const child = spawn(program, commandArgs, { env, stdio: "inherit" });
      child.once("error", reject);
      child.once("close", (code, signal) => resolve(signal ? 1 : (code ?? 1)));
    });
  }

  assert.equal(
    await run("git", ["fetch", "--tags", "origin", "main"]),
    0,
    "Cloud base fetch failed",
  );
  assert.equal(await run("npm", ["ci"]), 0, "Cloud npm install failed");
  assert.equal(
    await run("npx", ["playwright", "install", "chromium"]),
    0,
    "Cloud Chromium install failed",
  );
  const failed = [];
  for (const suite of suites) {
    console.log(`RUN ${suite}`);
    const command = [runner, "check", "--executor", "local", "--suite", suite];
    if (shard) command.push("--shard", `${shard.index}/${shard.total}`);
    const code = await run("cargo", command);
    console.log(`${code === 0 ? "PASS" : "FAIL"} ${suite} (exit ${code})`);
    if (code !== 0) failed.push(suite);
  }
  if (failed.length) console.error(`Cloud suites failed: ${failed.join(", ")}`);
  return failed.length ? 1 : 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exitCode = await runCloudWorker({
    runner: "xtask",
    args: process.argv.slice(2),
    sharded: [],
    electron: ["cloud-desktop"],
  });
}
