import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import { CI_WORKFLOW_PATH, errorMessage } from "./evidence_contract.mjs";

const defaultExecute = promisify(execFile);
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
/** `ci.yml` runs on a push of this branch only. */
const PUSH_BRANCH = "main";
/** One page of the unfiltered run list, the most that GitHub returns at once. */
const RECENT_RUNS = 100;

export function createEvidenceGithub({
  token,
  repository,
  serverUrl,
  fetch: fetchImpl = globalThis.fetch,
  execute = defaultExecute,
  write = writeFile,
}) {
  const apiRoot = githubApiRoot(serverUrl);
  const repositoryPath = repository
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");

  /** A next page makes the result absent, unless the caller asks for one page. */
  async function requestJson(route, { onePage = false } = {}) {
    const url = `${apiRoot}/repos/${repositoryPath}/${route}`;
    try {
      const response = await fetchImpl(url, {
        headers: apiHeaders(token),
      });
      if (!response.ok)
        return absent(`GitHub GET ${route} returned ${response.status}`);
      const value = await response.json();
      if (!onePage && response.headers.get("link")?.includes('rel="next"'))
        return absent(`GitHub GET ${route} exceeded the bounded listing`);
      return { outcome: "applicable", value };
    } catch (error) {
      return absent(`GitHub GET ${route} failed: ${errorMessage(error)}`);
    }
  }

  async function requestListing(route, field) {
    const result = await requestJson(withPageSize(route));
    if (result.outcome !== "applicable") return result;
    const values = field ? result.value?.[field] : result.value;
    if (!Array.isArray(values))
      return absent(`GitHub GET ${route} returned an invalid listing`);
    if (
      field &&
      Number.isFinite(result.value?.total_count) &&
      result.value.total_count > values.length
    )
      return absent(`GitHub GET ${route} exceeded the bounded listing`);
    return { outcome: "applicable", value: values };
  }

  /**
   * The CI runs of the event and commit among the newest runs of the
   * repository. GitHub's filtered run lists can lag behind this list. No filter
   * of GitHub chose these runs, so each one must name the workflow file, the
   * event, the commit and, for a push, the branch. An older run is not in it.
   */
  async function listRecentRuns(event, headSha) {
    const route = `actions/runs?per_page=${RECENT_RUNS}`;
    const result = await requestJson(route, { onePage: true });
    if (result.outcome !== "applicable") return result;
    const runs = result.value?.workflow_runs;
    if (!Array.isArray(runs))
      return absent(`GitHub GET ${route} returned an invalid listing`);
    return {
      outcome: "applicable",
      value: runs.filter(
        (run) =>
          run?.path === CI_WORKFLOW_PATH &&
          run.event === event &&
          run.head_sha === headSha &&
          (event !== "push" || run.head_branch === PUSH_BRANCH),
      ),
    };
  }

  /** The runs of the filtered list, or of the recent runs while it has none. */
  async function listCommitRuns(event, headSha, status = "") {
    const filtered = await requestListing(
      `actions/workflows/ci.yml/runs?event=${encodeURIComponent(event)}&head_sha=${encodeURIComponent(headSha)}${status}`,
      "workflow_runs",
    );
    if (filtered.outcome !== "applicable" || filtered.value.length > 0)
      return filtered;
    return await listRecentRuns(event, headSha);
  }

  return {
    listPulls: (commit) => requestListing(`commits/${commit}/pulls`),
    async listRuns(event, headSha) {
      const result = await listCommitRuns(event, headSha, "&status=success");
      if (result.outcome !== "applicable") return result;
      return {
        outcome: "applicable",
        value: result.value.filter(
          (run) => run.status === "completed" && run.conclusion === "success",
        ),
      };
    },
    listRunsInAnyStatus: (event, headSha) => listCommitRuns(event, headSha),
    readRun: (runId) => requestJson(`actions/runs/${runId}`),
    listJobs: (runId) => requestListing(`actions/runs/${runId}/jobs`, "jobs"),
    listArtifacts: (runId) =>
      requestListing(`actions/runs/${runId}/artifacts`, "artifacts"),
    async readCommitTree(commit) {
      const result = await requestJson(`git/commits/${commit}`);
      if (result.outcome !== "applicable") return result;
      const tree = result.value?.tree?.sha;
      if (typeof tree !== "string" || !/^[a-f0-9]{40}$/.test(tree))
        return absent(`GitHub commit ${commit} has no valid tree`);
      return { outcome: "applicable", value: tree };
    },
    async downloadArtifact(artifact, destination) {
      if (!safeArtifact(artifact))
        return invalid("verification artifact has an unsafe name or id");
      const route = `actions/artifacts/${artifact.id}/zip`;
      const apiUrl = `${apiRoot}/repos/${repositoryPath}/${route}`;
      let redirect;
      try {
        redirect = await fetchImpl(apiUrl, {
          headers: apiHeaders(token),
          redirect: "manual",
        });
      } catch (error) {
        return absent(`GitHub GET ${route} failed: ${errorMessage(error)}`);
      }
      if (!REDIRECTS.has(redirect.status))
        return absent(`GitHub GET ${route} returned ${redirect.status}`);
      const location = redirect.headers.get("location");
      if (!location) return absent(`GitHub GET ${route} omitted its redirect`);
      let archive;
      try {
        const response = await fetchImpl(new URL(location, apiUrl), {
          redirect: "follow",
        });
        if (!response.ok)
          return absent(`artifact blob download returned ${response.status}`);
        archive = new Uint8Array(await response.arrayBuffer());
      } catch (error) {
        return absent(`artifact blob download failed: ${errorMessage(error)}`);
      }
      const archivePath = path.join(
        path.dirname(destination),
        `${artifact.id}.zip`,
      );
      try {
        await write(archivePath, archive);
        await execute("unzip", ["-o", "-q", archivePath, "-d", destination]);
      } catch (error) {
        return invalid(`artifact extraction failed: ${errorMessage(error)}`);
      }
      return { outcome: "applicable" };
    },
  };
}

function githubApiRoot(serverUrl) {
  const normalized = serverUrl.replace(/\/$/, "");
  return normalized === "https://github.com"
    ? "https://api.github.com"
    : `${normalized}/api/v3`;
}

function withPageSize(route) {
  return `${route}${route.includes("?") ? "&" : "?"}per_page=100`;
}

function apiHeaders(token) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

function safeArtifact(artifact) {
  return (
    Number.isSafeInteger(artifact.id) &&
    artifact.id > 0 &&
    typeof artifact.name === "string" &&
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(artifact.name) &&
    artifact.name !== "." &&
    artifact.name !== ".."
  );
}

async function writeFile(file, bytes) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, bytes);
}

function absent(reason) {
  return { outcome: "absent", reason };
}

function invalid(reason) {
  return { outcome: "invalid", reason };
}
