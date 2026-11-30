import { setTimeout as delay } from "node:timers/promises";

import { CI_WORKFLOW_PATH } from "./evidence_contract.mjs";

/** Preparation waits at most this long for the CI run of the release commit. */
export const EVIDENCE_WAIT_LIMIT_MS = 120 * 60_000;
/** Preparation reads the state of that CI run again after this interval. */
export const EVIDENCE_POLL_INTERVAL_MS = 60_000;
/** This many failed reads of the run state in a row end the wait. */
const READ_FAILURE_LIMIT = 5;

/**
 * Selects evidence. When it is absent, waits while the CI push run of the
 * release commit has not finished, then selects once more. A release merge
 * runs the release profile on main, so that run can prove the tagged tree
 * after main has moved past the tested pull request run. The wait reads only
 * the run listing, so that a long wait stays inside the API rate limit. The
 * last selection also takes a run that finished just before the first read.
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
  const selection = await select();
  if (selection.result.outcome !== "absent") return selection;
  const unfinished = await waitForPushRun({
    github,
    tagCommit,
    repository,
    now,
    sleep,
    log,
  });
  if (unfinished)
    return {
      ...selection,
      result: {
        ...selection.result,
        reason: `CI run ${unfinished.id} on the release commit did not finish within ${EVIDENCE_WAIT_LIMIT_MS / 60_000} minutes`,
      },
    };
  return await select();
}

/** Returns the run that was still unfinished at the deadline, if any. */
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
  let unfinished;
  for (;;) {
    const listing = await github.listRunsInAnyStatus("push", tagCommit);
    if (listing.outcome === "applicable") {
      failures = 0;
      unfinished = findActivePushRun(listing.value, tagCommit, repository);
      if (!unfinished) return undefined;
    } else {
      failures += 1;
      log(
        `Cannot read the CI runs of release commit ${tagCommit}: ${listing.reason}`,
      );
      if (failures >= READ_FAILURE_LIMIT) return undefined;
    }
    if (now() >= deadline) return unfinished;
    if (unfinished)
      log(
        `Waiting for CI run ${unfinished.html_url ?? unfinished.id} (${unfinished.status}) on release commit ${tagCommit}`,
      );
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
