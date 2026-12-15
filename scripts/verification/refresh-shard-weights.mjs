import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

import { readReports } from "./aggregate.mjs";
import { githubRequest, greenMainRuns, runCount } from "./refresh-runs.mjs";
import { refreshTestSeconds } from "./rust-test-weights.mjs";
import { writeShardWeights } from "./shard-weights.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SCRATCH = path.join(ROOT, ".context", "shard-weights");
// The workflow whose runs measure the public weights.
const WORKFLOW = "ci.yml";

/**
 * Download each run's reports into its own directory under `reports`.
 * Resolve to the IDs of runs whose downloads passed and whose report sets
 * are complete. Remove the directory of each excluded run.
 */
export async function downloadReports(runIds, reports, download) {
  const used = [];
  for (const runId of runIds) {
    const directory = path.join(reports, runId);
    const downloaded = await download(runId, directory);
    if (downloaded && (await hasCompleteReportSet(directory))) {
      used.push(runId);
      continue;
    }
    await fs.rm(directory, { recursive: true, force: true });
    const reason = downloaded
      ? "its reports are incomplete."
      : "its reports could not be downloaded.";
    process.stderr.write(
      `Run ${runId} is left out of the browser and viewer weights: ${reason}\n`,
    );
  }
  return used;
}

async function hasCompleteReportSet(directory) {
  let reports;
  try {
    reports = await readReports(directory);
  } catch {
    return false;
  }

  const suites = new Map();
  for (const report of reports) {
    if (typeof report?.suite !== "string" || typeof report.runtime !== "string")
      return false;
    const runtimes = suites.get(report.suite) ?? new Map();
    const shards = runtimes.get(report.runtime) ?? [];
    shards.push(report.shard);
    runtimes.set(report.runtime, shards);
    suites.set(report.suite, runtimes);
  }
  return (
    suites.has("viewer") &&
    suites.has("browser") &&
    [...suites.values()].every((runtimes) =>
      [...runtimes.values()].every(hasCompleteShardGroup),
    )
  );
}

function hasCompleteShardGroup(shards) {
  const total = shards.length;
  if (total === 1 && shards[0] === null) return true;
  const indices = new Set();
  for (const shard of shards) {
    if (
      shard?.total !== total ||
      !Number.isInteger(shard.index) ||
      shard.index < 1 ||
      shard.index > total
    )
      return false;
    indices.add(shard.index);
  }
  return indices.size === total;
}

function downloadRunReports(repository, runId, directory) {
  const download = spawnSync(
    "gh",
    [
      ...["run", "download", runId, "--repo", repository],
      ...["--pattern", "verification-*", "--dir", directory],
    ],
    { stdio: "inherit" },
  );
  return download.status === 0;
}

/**
 * Refresh the browser and viewer weight files from the runs whose report
 * sets are complete, and resolve to one summary line. When no run is left,
 * keep the weight files, so that the Rust refresh still runs.
 */
export async function refreshReportWeights(
  repository,
  runIds,
  {
    reports = path.join(SCRATCH, "reports"),
    download = (runId, directory) =>
      downloadRunReports(repository, runId, directory),
  } = {},
) {
  const used = await downloadReports(runIds, reports, download);
  if (used.length === 0)
    return "Browser and viewer: no run gave a complete report set; kept the weights.";
  const counts = await writeShardWeights(reports);
  return `Browser and viewer: ${counts.browser} specs and ${counts.viewer} files from ${used.length} runs.`;
}

/**
 * Refresh every measured shard weight file from the newest green `main`
 * runs of `ci.yml` of `GITHUB_REPOSITORY`, or of `mokly-ai/mokly`: the browser
 * and viewer weights and the Rust test seconds. The Rust compile seconds come
 * from a local build, and the mockup shards have no weights.
 */
async function main(argv) {
  const count = runCount(argv, "npm run ci:refresh-shard-weights");
  const request = githubRequest(
    process.env.GITHUB_REPOSITORY || "mokly-ai/mokly",
  );
  const runIds = await greenMainRuns(request, count, WORKFLOW);
  if (runIds.length === 0) throw new Error("no green main run was found");
  await fs.rm(SCRATCH, { recursive: true, force: true });
  const lines = [`Runs, newest first: ${runIds.join(", ")}.`];
  lines.push(await refreshReportWeights(request.repository, runIds));
  const units = Object.entries(await refreshTestSeconds(request, runIds))
    .map(([host, count]) => `${count} on ${host}`)
    .join(", ");
  lines.push(
    `Rust tests: testSeconds of ${units} units. Refresh compileSeconds with \`node scripts/verification/rust-test-weights.mjs --compile\` after a build change.`,
  );
  lines.push("Mockup: Playwright splits its shards by test count; no weights.");
  process.stdout.write(`${lines.join("\n")}\n`);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(import.meta.filename)
)
  await main(process.argv.slice(2));
