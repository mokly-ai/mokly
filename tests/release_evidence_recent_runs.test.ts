import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { runReleaseEvidence } from "../scripts/release/evidence.mjs";
import { createEvidenceGithub } from "../scripts/release/evidence_github.mjs";

import {
  browserInventory,
  gitExecutor,
  nodeInventory,
  releaseReports,
  releaseRun,
  requiredJobs,
  TAG_COMMIT,
  verificationArtifacts,
} from "./helpers/release_evidence.js";
import {
  evidenceEnvironment,
  temporaryRoot,
} from "./helpers/release_evidence_runtime.js";

const MINUTE = 60_000;
const PULL_HEAD = "c".repeat(40);
const RECENT_RUNS = "/repos/mokly-ai/mokly/actions/runs";
const CI_RUNS = "/repos/mokly-ai/mokly/actions/workflows/ci.yml/runs";
const MERGED_PULL = {
  merged_at: "2026-09-22T10:20:00Z",
  merge_commit_sha: TAG_COMMIT,
  head: { sha: PULL_HEAD, repo: { full_name: "mokly-ai/mokly" } },
};

type Run = ReturnType<typeof releaseRun>;

const mainRun = (overrides: Record<string, unknown> = {}): Run =>
  releaseRun({ head_branch: "main", ...overrides });

/** The page of newest runs holds other runs too, and more pages follow it. */
function recentPage(runs: Run[]): Response {
  const others = [
    mainRun({ id: 900, head_sha: "f".repeat(40) }),
    mainRun({ id: 901, path: ".github/workflows/site.yml" }),
  ];
  return Response.json(
    { total_count: 11_888, workflow_runs: [...others, ...runs] },
    { headers: { link: `<https://api.github.com/next>; rel="next"` } },
  );
}

/**
 * Prepares a release against a GitHub double at the HTTP boundary. Each state
 * lasts one minute of the wait, and the last one stays. Each read gets a new
 * response: on Node 22.15, the garbage collection of a clone also cancels the
 * body of its original, and a later clone then fails.
 */
async function prepare(
  t: TestContext,
  states: {
    filtered?: Run[];
    recent: Run[] | (() => Response);
    byId?: Run | (() => Response);
  }[],
  { pulls = [] as unknown[], requiredCi = "success" } = {},
) {
  const root = await temporaryRoot(t);
  const reports = releaseReports();
  const recentReads: string[] = [];
  let idReads = 0;
  let minutes = 0;
  const fetch = async (input: string | URL | Request): Promise<Response> => {
    const url = new URL(String(input));
    const state = states[Math.min(minutes, states.length - 1)]!;
    if (url.pathname === RECENT_RUNS) {
      recentReads.push(url.search);
      return typeof state.recent === "function"
        ? state.recent()
        : recentPage(state.recent);
    }
    if (url.pathname === CI_RUNS) {
      const status = url.searchParams.get("status");
      const runs = (state.filtered ?? []).filter(
        (run) =>
          run.event === url.searchParams.get("event") &&
          run.head_sha === url.searchParams.get("head_sha") &&
          (!status || run.conclusion === status),
      );
      return Response.json({ total_count: runs.length, workflow_runs: runs });
    }
    if (url.pathname === `${RECENT_RUNS}/101`) {
      idReads += 1;
      return typeof state.byId === "function"
        ? state.byId()
        : Response.json(state.byId ?? null);
    }
    if (url.pathname.endsWith("/pulls")) return Response.json(pulls);
    if (url.pathname.endsWith("/jobs"))
      return Response.json({ total_count: 1, jobs: requiredJobs(requiredCi) });
    if (url.pathname.endsWith("/artifacts")) {
      const artifacts = verificationArtifacts();
      return Response.json({ total_count: artifacts.length, artifacts });
    }
    return url.pathname.endsWith("/zip")
      ? new Response(null, {
          status: 302,
          headers: { location: "https://objects.example.test/report.zip" },
        })
      : new Response(new Uint8Array([1]));
  };
  const record = runReleaseEvidence({
    env: evidenceEnvironment(path.join(root, "github-output")),
    repositoryRoot: root,
    execute: gitExecutor(),
    fetch,
    readReports: async () => reports,
    discoverNodeFiles: async () => nodeInventory(reports),
    discoverBrowserFiles: async () => browserInventory(reports),
    now: () => minutes * MINUTE,
    sleep: async (milliseconds: number) => {
      minutes += milliseconds / MINUTE;
    },
    log: () => {},
  });
  const outcome = await record.then(
    (value) => ({ selectedRunId: value.selectedRunId, error: "" }),
    (error: Error) => ({ selectedRunId: undefined, error: error.message }),
  );
  return { ...outcome, minutes, recentReads, idReads };
}

test("preparation takes a run that only the page of newest runs shows", async (t) => {
  const push = await prepare(t, [{ recent: [mainRun()] }]);
  assert.equal(push.selectedRunId, 101, push.error);
  assert.deepEqual(new Set(push.recentReads), new Set(["?per_page=100"]));

  const pullRun = releaseRun({
    id: 202,
    event: "pull_request",
    head_branch: "release-please--branches--main",
    head_sha: PULL_HEAD,
  });
  const pull = await prepare(t, [{ recent: [pullRun] }], {
    pulls: [MERGED_PULL],
  });
  assert.equal(pull.selectedRunId, 202, pull.error);
});

test("the page of newest runs gives each listing only the runs that it asks for", async () => {
  const running = mainRun({ id: 102, status: "in_progress", conclusion: null });
  const github = createEvidenceGithub({
    token: "token",
    repository: "mokly-ai/mokly",
    serverUrl: "https://github.com",
    fetch: async (input) =>
      new URL(String(input)).pathname === RECENT_RUNS
        ? recentPage([
            mainRun(),
            running,
            mainRun({ id: 103, conclusion: "failure" }),
            mainRun({ id: 104, event: "pull_request" }),
            mainRun({ id: 105, path: ".github/workflows/release.yml" }),
          ])
        : Response.json({ total_count: 0, workflow_runs: [] }),
  });
  const ids = async (listing: ReturnType<typeof github.listRuns>) =>
    (await listing).value?.map((run) => run.id);
  assert.deepEqual(await ids(github.listRuns("push", TAG_COMMIT)), [101]);
  assert.deepEqual(
    await ids(github.listRunsInAnyStatus("push", TAG_COMMIT)),
    [101, 102, 103],
  );
});

test("preparation reads no page of newest runs when the filtered listing has the run", async (t) => {
  const result = await prepare(t, [{ filtered: [mainRun()], recent: [] }]);
  assert.equal(result.selectedRunId, 101, result.error);
  assert.deepEqual(result.recentReads, []);
});

test("a run that is not evidence for the release commit never counts", async (t) => {
  for (const [name, runs] of Object.entries({
    "a page without the run": [],
    "another commit": [mainRun({ head_sha: "d".repeat(40) })],
    "another workflow": [mainRun({ path: ".github/workflows/release.yml" })],
    "another branch": [mainRun({ head_branch: "feature" })],
    "another event": [mainRun({ event: "workflow_dispatch" })],
    "a fork": [mainRun({ head_repository: { full_name: "fork/mokly" } })],
    "a pull request run of a commit that did not merge": [
      mainRun({ event: "pull_request" }),
    ],
    "a failed run": [mainRun({ conclusion: "failure" })],
    "a cancelled run": [mainRun({ conclusion: "cancelled" })],
  }))
    await t.test(name, async (t) => {
      const result = await prepare(t, [{ recent: runs }], {
        pulls: [MERGED_PULL],
      });
      assert.match(result.error, /CI evidence is absent/);
      assert.equal(result.minutes, 0);
    });
});

test("a found run still needs its successful Required CI job", async (t) => {
  const result = await prepare(t, [{ recent: [mainRun()] }], {
    requiredCi: "failure",
  });
  assert.match(result.error, /run 101 has no successful Required CI job/);
});

test("preparation waits for a running push run that only the page of newest runs shows", async (t) => {
  const running = mainRun({ status: "in_progress", conclusion: null });
  const passed = await prepare(t, [
    { recent: [running] },
    { recent: [running] },
    { recent: [mainRun()] },
  ]);
  assert.equal(passed.selectedRunId, 101, passed.error);
  assert.equal(passed.minutes, 2);

  const stuck = await prepare(t, [{ recent: [running] }]);
  assert.match(stuck.error, /CI run 101 .* did not finish within 120 minutes/);
});

test("a failed read of the page of newest runs is a failed read of the runs", async (t) => {
  const unavailable = () => new Response("unavailable", { status: 502 });
  const recovered = await prepare(t, [
    { recent: unavailable },
    { recent: () => Response.json({}) },
    { recent: [mainRun()] },
  ]);
  assert.equal(recovered.selectedRunId, 101, recovered.error);
  assert.equal(recovered.minutes, 2);

  const lost = await prepare(t, [{ recent: unavailable }]);
  assert.match(lost.error, /could not be read: .*actions\/runs.* returned 502/);
  assert.equal(lost.minutes, 4);
});

const RUNNING = mainRun({ status: "in_progress", conclusion: null });

test("the wait follows a run that no listing shows until it ends and a listing shows it", async (t) => {
  const older = mainRun({ id: 100, conclusion: "cancelled" });
  for (const filtered of [[], [older]]) {
    const result = await prepare(t, [
      { recent: [RUNNING] },
      { filtered, recent: [], byId: RUNNING },
      { filtered, recent: [], byId: mainRun() },
      { filtered: [...filtered, mainRun()], recent: [] },
    ]);
    assert.equal(result.selectedRunId, 101, result.error);
    assert.equal(result.minutes, 3);
    assert.equal(result.idReads, 2);
  }
  const listed = await prepare(t, [
    { recent: [RUNNING] },
    { filtered: [older], recent: [mainRun()], byId: mainRun() },
  ]);
  assert.equal(listed.selectedRunId, 101, listed.error);
  assert.equal(listed.minutes, 1);
});

test("a run that no listing shows is no evidence by itself", async (t) => {
  for (const [conclusion, minutes, error] of [
    ["failure", 1, /no applicable CI evidence was found/],
    ["cancelled", 1, /no applicable CI evidence was found/],
    ["success", 120, /CI run 101 .* passed, but the run lists .* 120 minutes/],
  ] as const) {
    const result = await prepare(t, [
      { recent: [RUNNING] },
      { recent: [], byId: mainRun({ conclusion }) },
    ]);
    assert.match(result.error, error);
    assert.equal(result.minutes, minutes, conclusion);
  }
});

test("a failed read of a run by its ID is a failed read of the runs", async (t) => {
  for (const [name, byId] of Object.entries({
    "an error": () => new Response("unavailable", { status: 502 }),
    "no run": () => Response.json(null),
    "another run": mainRun({ id: 102 }),
    "another commit": mainRun({ head_sha: "d".repeat(40) }),
    "another workflow": mainRun({ path: ".github/workflows/release.yml" }),
    "another event": mainRun({ event: "workflow_dispatch" }),
    "a fork": mainRun({ head_repository: { full_name: "fork/mokly" } }),
  })) {
    const lost = { recent: [], byId };
    const recovered = await prepare(t, [
      { recent: [RUNNING] },
      lost,
      { filtered: [mainRun()], recent: [] },
    ]);
    assert.equal(recovered.selectedRunId, 101, `${name}: ${recovered.error}`);
    const result = await prepare(t, [{ recent: [RUNNING] }, lost]);
    assert.match(result.error, /could not be read: .*run/, name);
    assert.equal(result.minutes, 5, name);
  }
});
