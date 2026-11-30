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
 * the run listing, so that a long wait stays inside the API rate limit. The
 * last selection also takes a run that finished just before a read. When it
 * is still absent, its reason says why the wait ended without evidence.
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
 * Returns why the wait ended while the run state was unknown or unfinished,
 * or nothing when no unfinished push run remains.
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
  let failures = 0;
  for (;;) {
    const listing = await github.listRunsInAnyStatus("push", tagCommit);
    let reason;
    if (listing.outcome === "applicable") {
      failures = 0;
      const run = findActivePushRun(listing.value, tagCommit, repository);
      if (!run) return undefined;
      reason = `CI run ${run.id} on the release commit did not finish within ${EVIDENCE_WAIT_LIMIT_MS / 60_000} minutes`;
      log(
        `Waiting for CI run ${run.html_url ?? run.id} (${run.status}) on release commit ${tagCommit}`,
      );
    } else {
      failures += 1;
      reason = `the CI runs of the release commit could not be read: ${listing.reason}`;
      log(
        `Cannot read the CI runs of release commit ${tagCommit}: ${listing.reason}`,
      );
      if (failures >= READ_FAILURE_LIMIT) return reason;
    }
    if (now() >= deadline) return reason;
    await sleep(EVIDENCE_POLL_INTERVAL_MS);
  }
}

function findActivePushRun(runs, tagCommit, repository) {
  const normalizedRepository = repository.toLowerCase();
  return runs.find(
    (run) =>
      run.status !== "completed" &&
      run.event === "push" &&
      run.head_sha === tagCommit &&
      run.path === CI_WORKFLOW_PATH &&
      run.head_repository?.full_name?.toLowerCase() === normalizedRepository,
  );
}
