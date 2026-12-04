import type { GitHubRequest } from "./ci-timing-jobs.mjs";

/** The IDs of the newest green CI runs of pushes to `main`, newest first. */
export function greenMainRuns(
  request: GitHubRequest,
  count: number,
): Promise<string[]>;

/** The newest run whose App checks shards all passed, or null. */
export function completeAppRun(
  request: GitHubRequest,
  runIds: readonly string[],
): Promise<{ runId: string; jobIds: number[] } | null>;

type ReportDownload = (
  runId: string,
  directory: string,
) => boolean | Promise<boolean>;

/** Download reports and remove run directories with failed downloads or incomplete report sets. */
export function downloadReports(
  runIds: readonly string[],
  reports: string,
  download: ReportDownload,
): Promise<string[]>;

/** Refresh the browser and viewer weights from complete report sets and return a summary. */
export function refreshReportWeights(
  repository: string,
  runIds: readonly string[],
  options?: { reports?: string; download?: ReportDownload },
): Promise<string>;
