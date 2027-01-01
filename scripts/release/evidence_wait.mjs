import { setTimeout as delay } from "node:timers/promises";

import { CI_WORKFLOW_PATH } from "./evidence_contract.mjs";

/** Preparation waits at most this long for the CI run of the release commit. */
const EVIDENCE_WAIT_LIMIT_MS = 120 * 60_000;
/** Preparation reads the state of that CI run again after this interval. */
const EVIDENCE_POLL_INTERVAL_MS = 60_000;
/** This many failed reads of the run state in a row end the wait. */
const READ_FAILURE_LIMIT = 5;

/**
 * Selects evidence. When it is absent, waits while the CI push run of the
 * release commit has not finished, then selects once more. A release merge
 * runs the release profile on main, so that run can prove the tagged tree
 * after main has moved past the tested pull request run. The wait reads only
 * the run listing and the runs that left it, so that a long wait stays inside
 * the API rate limit. The last selection also takes a run that finished just
 * before a read. When it is still absent, its reason says why the wait ended
 * without evidence.
 */
export async function selectEvidenceWhileCiRuns({
  github,
  tagCommit,
  repository,
  select,
  now = Date.now,
  sleep = delay,
  log = (line) => process.stderr.write(`${line}\n`),
}) {
  const first = await select();
  if (first.result.outcome !== "absent") return first;
  const waitReason = await waitForPushRun({
    github,
    tagCommit,
    repository,
    now,
    sleep,
    log,
  });
  const last = await select();
  if (last.result.outcome !== "absent" || !waitReason) return last;
  return { ...last, result: { ...last.result, reason: waitReason } };
}

/**
 * Returns why the wait ended while the run state was unknown, unfinished or
 * not listed, or nothing when no push run remains to wait for.
 */
async function waitForPushRun({
  github,
  tagCommit,
  repository,
  now,
  sleep,
  log,
}) {
  const deadline = now() + EVIDENCE_WAIT_LIMIT_MS;
  const limit = `within ${EVIDENCE_WAIT_LIMIT_MS / 60_000} minutes`;
  const known = new Set();
  let failures = 0;
  for (;;) {
    const read = await readAwaitedRun(github, tagCommit, repository, known);
    let reason;
    if (read.outcome === "applicable") {
      failures = 0;
      const run = read.value;
      if (!run) return undefined;
      reason =
        run.status === "completed"
          ? `CI run ${run.id} on the release commit passed, but the run lists of GitHub did not show it ${limit}`
          : `CI run ${run.id} on the release commit did not finish ${limit}`;
      log(
        `Waiting for CI run ${run.html_url ?? run.id} (${run.status}) on release commit ${tagCommit}`,
      );
    } else {
      failures += 1;
      reason = `the CI runs of the release commit could not be read: ${read.reason}`;
      log(
        `Cannot read the CI runs of release commit ${tagCommit}: ${read.reason}`,
      );
      if (failures >= READ_FAILURE_LIMIT) return reason;
    }
    if (now() >= deadline) return reason;
    await sleep(EVIDENCE_POLL_INTERVAL_MS);
  }
}

/**
 * The push run that the wait follows, or no value when none remains. `known`
 * holds the ID of each unfinished run that the listing showed. A run that is
 * no longer listed is read by its ID. When it passed, the wait goes on until
 * the listing of passed runs shows it, because the selection takes a run only
 * from there.
 */
async function readAwaitedRun(github, tagCommit, repository, known) {
  const listing = await github.listRunsInAnyStatus("push", tagCommit);
  if (listing.outcome !== "applicable") return listing;
  const runs = listing.value.filter((run) =>
    isPushRun(run, tagCommit, repository),
  );
  for (const run of runs)
    if (run.status === "completed") known.delete(run.id);
    else known.add(run.id);
  const active = runs.find((run) => run.status !== "completed");
  if (active) return { outcome: "applicable", value: active };
  for (const id of known) {
    const read = await github.readRun(id);
    if (read.outcome !== "applicable") return read;
    const run = read.value;
    if (run?.id !== id || !isPushRun(run, tagCommit, repository))
      return {
        outcome: "absent",
        reason: `GitHub did not return CI run ${id} for its ID`,
      };
    if (run.status !== "completed") return read;
    if (run.conclusion === "success") {
      const passed = await github.listRuns("push", tagCommit);
      if (passed.outcome !== "applicable") return passed;
      if (!passed.value.some((listed) => listed.id === id)) return read;
    }
    known.delete(id);
  }
  return { outcome: "applicable", value: undefined };
}

function isPushRun(run, tagCommit, repository) {
  return (
    run.event === "push" &&
    run.head_sha === tagCommit &&
    run.path === CI_WORKFLOW_PATH &&
    run.head_repository?.full_name?.toLowerCase() === repository.toLowerCase()
  );
}
