import { setTimeout as delay } from "node:timers/promises";

import { CI_WORKFLOW_PATH } from "./evidence_contract.mjs";

/** Preparation waits at most this long for the CI run of the release commit. */
export const EVIDENCE_WAIT_LIMIT_MS = 120 * 60_000;
/** Preparation reads the state of that CI run again after this interval. */
export const EVIDENCE_POLL_INTERVAL_MS = 60_000;

/**
 * Selects evidence, and selects it again while the CI push run of the
 * release commit has not finished. A release merge runs the release profile
 * on main, so that run can prove the tagged tree after main has moved past
 * the tested pull request run. Only an absent result waits: applicable and
 * invalid results return at once.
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
  const deadline = now() + EVIDENCE_WAIT_LIMIT_MS;
  let selection = await select();
  while (selection.result.outcome === "absent") {
    const active = await github.listRunsInAnyStatus("push", tagCommit);
    if (active.outcome !== "applicable") return selection;
    const run = findActivePushRun(active.value, tagCommit, repository);
    if (!run) return selection;
    if (now() >= deadline)
      return {
        ...selection,
        result: {
          outcome: "absent",
          reason: `CI run ${run.id} on the release commit did not finish within ${EVIDENCE_WAIT_LIMIT_MS / 60_000} minutes`,
        },
      };
    log(
      `Waiting for CI run ${run.html_url ?? run.id} (${run.status}) on release commit ${tagCommit}`,
    );
    await sleep(EVIDENCE_POLL_INTERVAL_MS);
    selection = await select();
  }
  return selection;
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
