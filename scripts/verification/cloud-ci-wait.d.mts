export interface CloudCiWaitOptions {
  env: Readonly<Record<string, string | undefined>>;
  fetch: (input: string, init: RequestInit) => Promise<Response>;
  /** Resolve after the given number of milliseconds. */
  sleep: (milliseconds: number) => Promise<unknown>;
  /** The current time in milliseconds. */
  now: () => number;
  write: { stdout: (text: string) => void; stderr: (text: string) => void };
}

/**
 * Wait for the job `Required cloud CI` of the newest Cloud CI run that tested
 * the same checkout for the same event. Resolve to 0 when that job succeeded,
 * or at once outside the shared repository, and to 1 otherwise.
 */
export function waitForCloudCi(options: CloudCiWaitOptions): Promise<0 | 1>;
