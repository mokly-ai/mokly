import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { writeReport } from "../scripts/verification/evidence.mjs";
import {
  completeAppRun,
  downloadReports,
  greenMainRuns,
  refreshReportWeights,
} from "../scripts/verification/refresh-shard-weights.mjs";

import {
  ciReports,
  type VerificationReportFixture,
} from "./helpers/verification_evidence.js";

/** A fake GitHub API that answers each path from a table and records it. */
function api(responses: Record<string, unknown>) {
  const paths: string[] = [];
  const fetch = async (input: string | URL | Request) => {
    const url = new URL(String(input));
    const path = `${url.pathname}${url.search}`;
    paths.push(path);
    if (!(path in responses)) return new Response("{}", { status: 404 });
    return new Response(JSON.stringify(responses[path]));
  };
  return {
    paths,
    request: {
      fetch,
      apiUrl: "https://api.example.test",
      repository: "owner/repository",
      token: "token-value",
    },
  };
}

const RUNS =
  "/repos/owner/repository/actions/workflows/ci.yml/runs?branch=main&event=push&status=success&per_page=3";

function jobsPath(runId: string) {
  return `/repos/owner/repository/actions/runs/${runId}/jobs?filter=latest&per_page=100&page=1`;
}

function jobs(...entries: [number, string, string][]) {
  return {
    total_count: entries.length,
    jobs: entries.map(([id, name, conclusion]) => ({ id, name, conclusion })),
  };
}

test("the refresh reads the newest passed CI runs of pushes to main", async () => {
  const { paths, request } = api({
    [RUNS]: { workflow_runs: [{ id: 30 }, { id: 20 }, { id: 10 }] },
  });
  assert.deepEqual(await greenMainRuns(request, 3), ["30", "20", "10"]);
  assert.deepEqual(paths, [RUNS]);
});

test("the app weights come from the newest run in which every App checks shard passed", async () => {
  const { request } = api({
    [jobsPath("30")]: jobs(
      [301, "App checks 1/2", "success"],
      [302, "App checks 2/2", "failure"],
    ),
    [jobsPath("20")]: jobs([201, "App checks 1/2", "success"]),
    [jobsPath("10")]: jobs(
      [101, "App checks 1/2", "success"],
      [100, "Browser (Node 22.15.0, shard 1/2)", "success"],
      [102, "App checks 2/2", "success"],
    ),
  });
  assert.deepEqual(await completeAppRun(request, ["30", "20", "10"]), {
    runId: "10",
    jobIds: [101, 102],
  });
  assert.equal(await completeAppRun(request, ["30", "20"]), null);
});

async function writeReportSet(
  directory: string,
  reports: readonly VerificationReportFixture[],
) {
  await Promise.all(
    reports.map((report, index) =>
      writeReport(path.join(directory, `report-${index}.json`), report),
    ),
  );
}

test("the refresh excludes a failed download with complete reports", async (context) => {
  const reports = await fs.mkdtemp(
    path.join(os.tmpdir(), "mokly-shard-reports-"),
  );
  context.after(() => fs.rm(reports, { recursive: true, force: true }));
  const complete = ciReports(["node-22.15.0"], { viewer: 1, browser: 1 });

  const used = await downloadReports(
    ["30", "20", "10"],
    reports,
    async (runId, directory) => {
      await writeReportSet(directory, complete);
      return runId !== "20";
    },
  );

  assert.deepEqual(used, ["30", "10"]);
  assert.deepEqual((await fs.readdir(reports)).sort(), ["10", "30"]);
});

test("the refresh removes incomplete reports from a successful download", async (context) => {
  const reports = await fs.mkdtemp(
    path.join(os.tmpdir(), "mokly-shard-reports-"),
  );
  context.after(() => fs.rm(reports, { recursive: true, force: true }));

  const complete = ciReports(["node-22.15.0", "node-24"], {
    viewer: 1,
    browser: 2,
  }).map((report) =>
    report.suite === "viewer" ? { ...report, shard: null } : report,
  );
  const incomplete = complete.filter(
    (report) => report.suite !== "browser" || report.shard?.index !== 2,
  );
  const used = await downloadReports(
    ["30", "20"],
    reports,
    async (runId, directory) => {
      await writeReportSet(directory, runId === "30" ? incomplete : complete);
      return true;
    },
  );

  assert.deepEqual(used, ["20"]);
  assert.deepEqual(await fs.readdir(reports), ["20"]);
});

test("the refresh keeps the browser and viewer weights when every download fails", async (context) => {
  const reports = await fs.mkdtemp(
    path.join(os.tmpdir(), "mokly-shard-reports-"),
  );
  context.after(() => fs.rm(reports, { recursive: true, force: true }));

  const summary = refreshReportWeights("owner/repository", ["30", "20"], {
    reports,
    download: () => false,
  });

  await assert.doesNotReject(summary);
  assert.equal(
    await summary,
    "Browser and viewer: no run gave a complete report set; kept the weights.",
  );
});
