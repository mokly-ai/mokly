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
