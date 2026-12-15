import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

import { cloudCiResult, matchingRun } from "./cloud-ci-runs.mjs";

/**
 * The ID of `mokly-ai/mokly`, the repository that holds the public and the
 * private code until the cut. Only there does Required CI need a private run.
 */
const SHARED_REPOSITORY_ID = "1305675953";
/** The time between two reads of the API. */
const POLL_SECONDS = 30;
/** Both workflows start on the same event, so a run appears within minutes. */
const REGISTRATION_MINUTES = 10;
/**
 * The longest Cloud CI job may run 120 minutes. The deadline stays below the
 * 150-minute limit of the Required CI job, so the job says why it failed.
 */
const DEADLINE_MINUTES = 140;

const USAGE =
  "cloud-ci-wait.mjs needs GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_REPOSITORY_ID, GITHUB_EVENT_NAME, GITHUB_SHA, the 40-character checkout that this job tested, and CLOUD_CI_COMMIT, the 40-character head commit of that checkout.";

/**
 * Wait for the result of the job `Required cloud CI` in the newest Cloud CI
 * run that tested the same checkout for the same event. Outside the shared
 * repository, resolve to 0 at once. Resolve to 1 when that job concluded
 * otherwise, when no workflow or run appeared within the registration time,
 * or when the job did not complete before the deadline. A failed read of the
 * API is retried until then.
 */
export async function waitForCloudCi({ env, fetch, sleep, now, write }) {
  const request = readRequest(env, fetch);
  if (!request) {
    write.stderr(`${USAGE}\n`);
    return 1;
  }
  if (request.repositoryId !== SHARED_REPOSITORY_ID) {
    write.stdout(
      `::notice title=Cloud CI::${request.repository} is not the shared repository, so Required CI waits for no private CI run.\n`,
    );
    return 0;
  }
  const started = now();
  const subject = `checkout ${request.checkout} of the ${request.event} event`;
  let found = { workflow: false, run: false };
  for (;;) {
    let lastError = null;
    try {
      const match = await matchingRun(request, found.workflow);
      found = {
        workflow: match.workflow,
        run: found.run || match.run !== null,
      };
      if (match.run) {
        const result = await cloudCiResult(request, match.run);
        if (result.done) {
          (result.passed ? write.stdout : write.stderr)(`${result.message}\n`);
          return result.passed ? 0 : 1;
        }
        write.stdout(`Waiting for ${result.message}\n`);
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      write.stderr(`Could not read the Cloud CI runs: ${lastError}\n`);
    }
    const minutes = (now() - started) / 60_000;
    if (!found.run && minutes >= REGISTRATION_MINUTES) {
      write.stderr(missingRun(subject, request.event, found, lastError));
      return 1;
    }
    if (minutes >= DEADLINE_MINUTES) {
      write.stderr(
        `Required cloud CI of ${subject} did not complete within ${DEADLINE_MINUTES} minutes. Re-run this job after it completes.\n`,
      );
      return 1;
    }
    await sleep(POLL_SECONDS * 1000);
  }
}

function readRequest(env, fetch) {
  const repository = env.GITHUB_REPOSITORY ?? "";
  const repositoryId = env.GITHUB_REPOSITORY_ID ?? "";
  const commit = env.CLOUD_CI_COMMIT ?? "";
  const checkout = env.GITHUB_SHA ?? "";
  const event = env.GITHUB_EVENT_NAME ?? "";
  if (
    !env.GITHUB_TOKEN ||
    !/^[\w.-]+\/[\w.-]+$/u.test(repository) ||
    !/^[1-9][0-9]*$/u.test(repositoryId) ||
    !/^[0-9a-f]{40}$/u.test(commit) ||
    !/^[0-9a-f]{40}$/u.test(checkout) ||
    !/^[a-z_]+$/u.test(event)
  )
    return null;
  return {
    fetch,
    apiUrl: env.GITHUB_API_URL || "https://api.github.com",
    token: env.GITHUB_TOKEN,
    repository,
    repositoryId,
    commit,
    checkout,
    event,
  };
}

function missingRun(subject, event, found, lastError) {
  const lines = [
    found.workflow
      ? `No Cloud CI run of ${subject} appeared within ${REGISTRATION_MINUTES} minutes.`
      : `GitHub listed no cloud-ci.yml workflow within ${REGISTRATION_MINUTES} minutes, and the shared repository needs its run of ${subject}.`,
  ];
  if (lastError) lines.push(`The last read of the runs failed: ${lastError}`);
  lines.push(
    event === "workflow_dispatch"
      ? "A manual run of CI needs a manual run of Cloud CI on the same branch. Start it, then re-run this job."
      : "Check that the Cloud CI workflow is enabled, then re-run this job.",
  );
  return `${lines.join("\n")}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = await waitForCloudCi({
    env: process.env,
    fetch: globalThis.fetch,
    sleep: (milliseconds) => delay(milliseconds),
    now: Date.now,
    write: {
      stdout: (text) => process.stdout.write(text),
      stderr: (text) => process.stderr.write(text),
    },
  });
