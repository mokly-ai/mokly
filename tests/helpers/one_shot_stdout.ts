const duration = / \((?:[0-9]+ms|[0-9]+\.[0-9]s|[0-9]+m [0-5][0-9]s)\)(?=\n)/gu;
const cacheDirectory = /(^Mokly cache: )[^\r\n]+(?=\n)/gmu;

/** Mask phase durations and the directory in the cache announcement. */
export function maskOneShotStdout(stdout: string): string {
  return stdout
    .replace(cacheDirectory, "$1<cache directory>")
    .replace(duration, " (<duration>)");
}
