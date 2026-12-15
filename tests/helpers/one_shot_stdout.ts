const duration = / \((?:[0-9]+ms|[0-9]+\.[0-9]s|[0-9]+m [0-5][0-9]s)\)(?=\n)/gu;

/** Keep every stdout byte except the duration at the end of a phase line. */
export function maskDurations(stdout: string): string {
  return stdout.replace(duration, " (<duration>)");
}
