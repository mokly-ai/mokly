import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { runReleaseEvidence } from "../scripts/release/evidence.mjs";
import type { EvidenceGithub } from "../scripts/release/evidence_github.mjs";

import {
  browserInventory,
  gitExecutor,
  nodeInventory,
  releaseReports,
  releaseRun,
  TAG_COMMIT,
} from "./helpers/release_evidence.js";
import {
  evidenceEnvironment,
  githubFixture,
  temporaryRoot,
} from "./helpers/release_evidence_runtime.js";

const MINUTE = 60_000;

/** A clock that moves only when the code under test sleeps. */
function fakeClock() {
  const sleeps: number[] = [];
  let time = 0;
  return {
    sleeps,
    now: () => time,
    sleep: async (milliseconds: number) => {
      sleeps.push(milliseconds);
      time += milliseconds;
    },
  };
}

async function runWith(
  root: string,
  github: EvidenceGithub,
  clock: ReturnType<typeof fakeClock>,
) {
  const reports = releaseReports();
  return await runReleaseEvidence({
    env: evidenceEnvironment(path.join(root, "github-output")),
    repositoryRoot: root,
    execute: gitExecutor(),
    createGithub: () => github,
    readReports: async () => reports,
    discoverNodeFiles: async () => nodeInventory(reports),
    discoverBrowserFiles: async () => browserInventory(reports),
    now: clock.now,
    sleep: clock.sleep,
    log: () => {},
  });
}

test("preparation waits for the running CI push run of the release commit and takes its evidence", async (t) => {
  const root = await temporaryRoot(t);
  const clock = fakeClock();
  const finished = releaseRun();
  const running = releaseRun({ status: "in_progress", conclusion: null });
  const done = () => clock.sleeps.length >= 2;
  let selections = 0;
  const github = {
    ...githubFixture(finished),
    listPulls: async () => {
      selections += 1;
      return { outcome: "applicable" as const, value: [] };
    },
    listRuns: async (event: string) => ({
      outcome: "applicable" as const,
      value: event === "push" && done() ? [finished] : [],
    }),
    listRunsInAnyStatus: async (event: string) => ({
      outcome: "applicable" as const,
      value: event === "push" ? [done() ? finished : running] : [],
    }),
  };
  const record = await runWith(root, github, clock);
  assert.equal(record.outcome, "applicable");
  assert.equal(record.selectedRunId, 101);
  assert.deepEqual(clock.sleeps, [MINUTE, MINUTE]);
  // The wait reads only the run listing: one selection before it, one after.
  assert.equal(selections, 2);
});

test("preparation takes a push run that finished just after the first selection", async (t) => {
  const root = await temporaryRoot(t);
  const clock = fakeClock();
  const finished = releaseRun();
  let pushListings = 0;
  const github = {
    ...githubFixture(finished),
    listRuns: async (event: string) => {
      if (event === "push") pushListings += 1;
      return {
        outcome: "applicable" as const,
        value: event === "push" && pushListings > 1 ? [finished] : [],
      };
    },
  };
  const record = await runWith(root, github, clock);
  assert.equal(record.outcome, "applicable");
  assert.equal(record.selectedRunId, 101);
  assert.deepEqual(clock.sleeps, []);
});

test("one failed read of the CI run state does not end the wait", async (t) => {
  const root = await temporaryRoot(t);
  const clock = fakeClock();
  const finished = releaseRun();
  const running = releaseRun({ status: "in_progress", conclusion: null });
  const states = ["failed", "running", "finished"];
  const github = {
    ...githubFixture(finished),
    listRuns: async (event: string) => ({
      outcome: "applicable" as const,
      value: event === "push" && states.length === 0 ? [finished] : [],
    }),
    listRunsInAnyStatus: async () => {
      const state = states.shift();
      if (state === "failed")
        return { outcome: "absent" as const, reason: "GitHub returned 502" };
      return {
        outcome: "applicable" as const,
        value: [state === "running" ? running : finished],
      };
    },
  };
  const record = await runWith(root, github, clock);
  assert.equal(record.outcome, "applicable");
  assert.deepEqual(clock.sleeps, [MINUTE, MINUTE]);
});

test("preparation takes valid pull request evidence without waiting for the push run", async (t) => {
  const root = await temporaryRoot(t);
  const clock = fakeClock();
  const head = "c".repeat(40);
  const pullRun = releaseRun({
    id: 202,
    event: "pull_request",
    head_sha: head,
  });
  const running = releaseRun({ status: "in_progress", conclusion: null });
  const github = {
    ...githubFixture(pullRun),
    listPulls: async () => ({
      outcome: "applicable" as const,
      value: [
        {
          merged_at: "2026-09-22T10:20:00Z",
          merge_commit_sha: TAG_COMMIT,
          head: { sha: head, repo: { full_name: "mokly-ai/mokly" } },
        },
      ],
    }),
    listRuns: async (event: string) => ({
      outcome: "applicable" as const,
      value: event === "pull_request" ? [pullRun] : [],
    }),
    listRunsInAnyStatus: async (event: string) => ({
      outcome: "applicable" as const,
      value: event === "push" ? [running] : [],
    }),
  };
  const record = await runWith(root, github, clock);
  assert.equal(record.outcome, "applicable");
  assert.equal(record.selectedRunId, 202);
  assert.deepEqual(clock.sleeps, []);
});

test("preparation stops after 120 minutes and names the unfinished CI run", async (t) => {
  const root = await temporaryRoot(t);
  const clock = fakeClock();
  const running = releaseRun({ status: "queued", conclusion: null });
  const github = {
    ...githubFixture(running),
    listRuns: async () => ({ outcome: "applicable" as const, value: [] }),
  };
  await assert.rejects(
    runWith(root, github, clock),
    /CI evidence is absent: CI run 101 on the release commit did not finish within 120 minutes\./,
  );
  assert.equal(clock.sleeps.length, 120);
});

test("a failed read at the deadline does not hide evidence that exists", async (t) => {
  const root = await temporaryRoot(t);
  const clock = fakeClock();
  const finished = releaseRun();
  const running = releaseRun({ status: "in_progress", conclusion: null });
  const atDeadline = () => clock.sleeps.length >= 120;
  const github = {
    ...githubFixture(finished),
    listRuns: async (event: string) => ({
      outcome: "applicable" as const,
      value: event === "push" && atDeadline() ? [finished] : [],
    }),
    listRunsInAnyStatus: async () =>
      atDeadline()
        ? { outcome: "absent" as const, reason: "GitHub returned 502" }
        : { outcome: "applicable" as const, value: [running] },
  };
  const record = await runWith(root, github, clock);
  assert.equal(record.outcome, "applicable");
  assert.equal(record.selectedRunId, 101);
});

test("five failed reads in a row end the wait and name the read failure", async (t) => {
  const root = await temporaryRoot(t);
  const clock = fakeClock();
  const github = {
    ...githubFixture(releaseRun()),
    listRuns: async () => ({ outcome: "applicable" as const, value: [] }),
    listRunsInAnyStatus: async () => ({
      outcome: "absent" as const,
      reason: "GitHub returned 502",
    }),
  };
  await assert.rejects(
    runWith(root, github, clock),
    /CI evidence is absent: the CI runs of the release commit could not be read: GitHub returned 502\./,
  );
  assert.equal(clock.sleeps.length, 4);
});
