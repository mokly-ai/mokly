/** The private workflow whose run Required CI requires until the cut. */
const CLOUD_CI_WORKFLOW = "cloud-ci.yml";
/** The job of Cloud CI whose result decides the private part of Required CI. */
const REQUIRED_JOB = "Required cloud CI";
const NEXT_STEP =
  "Fix the failure, re-run the failed jobs of that run, then re-run this job.";

/**
 * Find the newest Cloud CI run of the head commit and event whose run name
 * names the same checkout and event. Cloud CI names each run after the event
 * and the commit that it checked out, so a run of another pull request with
 * the same head never counts. Resolve to whether GitHub lists the workflow,
 * and to the run, or null while no such run exists.
 */
export async function matchingRun(request, workflowListed) {
  if (!workflowListed) {
    const lookup = await github(request, workflowPath(request));
    if (lookup.status === 404) return { workflow: false, run: null };
    expectOk(lookup, workflowPath(request));
  }
  const path = `${workflowPath(request)}/runs?head_sha=${request.commit}&event=${request.event}&exclude_pull_requests=true&per_page=100`;
  const response = await github(request, path);
  expectOk(response, path);
  const entries = response.body?.workflow_runs;
  if (!Array.isArray(entries))
    throw new Error(`GitHub GET ${path} returned no workflow_runs array`);
  const title = `Cloud CI ${request.event} ${request.checkout}`;
  const [run] = entries
    .map((entry) => parseRun(entry, path))
    .filter(
      (run) =>
        run.commit === request.commit &&
        run.event === request.event &&
        run.title === title,
    )
    .sort((left, right) => right.number - left.number || right.id - left.id);
  return { workflow: true, run: run ?? null };
}

/**
 * Read `Required cloud CI` in the newest attempt of the run. Resolve to done
 * with a pass or a failure, or to not done while the job has not completed,
 * each with a message.
 */
export async function cloudCiResult(request, run) {
  const path = `/repos/${request.repository}/actions/runs/${run.id}/jobs?filter=latest&per_page=100`;
  const response = await github(request, path);
  expectOk(response, path);
  const jobs = response.body?.jobs;
  if (!Array.isArray(jobs))
    throw new Error(`GitHub GET ${path} returned no jobs array`);
  const required = jobs.filter((job) => job?.name === REQUIRED_JOB);
  if (
    required.length > 1 ||
    required.some((job) => typeof job.status !== "string")
  )
    throw new Error(
      `GitHub GET ${path} returned an unexpected ${REQUIRED_JOB}`,
    );
  const [job] = required;
  if (job?.status === "completed") {
    const passed = job.conclusion === "success";
    const result = passed
      ? "succeeded"
      : `concluded ${job.conclusion ?? "without a conclusion"}`;
    const message = `${REQUIRED_JOB} of Cloud CI run ${run.url} ${result} for checkout ${request.checkout}.`;
    return {
      done: true,
      passed,
      message: passed ? message : `${message}\n${NEXT_STEP}`,
    };
  }
  if (!job && run.status === "completed")
    return {
      done: true,
      passed: false,
      message: `Cloud CI run ${run.url} concluded ${run.conclusion ?? "without a conclusion"} with no ${REQUIRED_JOB} result.\n${run.conclusion === "action_required" ? "Approve that run, then re-run this job." : NEXT_STEP}`,
    };
  return {
    done: false,
    passed: false,
    message: `${REQUIRED_JOB} of Cloud CI run ${run.url}: ${job?.status ?? run.status}.`,
  };
}

function workflowPath({ repository }) {
  return `/repos/${repository}/actions/workflows/${CLOUD_CI_WORKFLOW}`;
}

function parseRun(entry, path) {
  const valid =
    typeof entry === "object" &&
    entry !== null &&
    Number.isSafeInteger(entry.id) &&
    Number.isSafeInteger(entry.run_number) &&
    typeof entry.status === "string" &&
    (entry.conclusion === null || typeof entry.conclusion === "string") &&
    typeof entry.html_url === "string" &&
    typeof entry.head_sha === "string" &&
    typeof entry.event === "string" &&
    typeof entry.display_title === "string";
  if (!valid) throw new Error(`GitHub GET ${path} returned an unexpected run`);
  return {
    id: entry.id,
    number: entry.run_number,
    status: entry.status,
    conclusion: entry.conclusion,
    url: entry.html_url,
    commit: entry.head_sha,
    event: entry.event,
    title: entry.display_title,
  };
}

async function github({ fetch, apiUrl, token }, path) {
  const response = await fetch(`${apiUrl}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "mokly-cloud-ci-wait",
    },
  });
  const body = response.ok ? await response.json() : null;
  return { status: response.status, body };
}

function expectOk(response, path) {
  if (response.status < 200 || response.status > 299)
    throw new Error(
      `GitHub GET ${path} failed (${response.status}); the job needs actions: read`,
    );
}
