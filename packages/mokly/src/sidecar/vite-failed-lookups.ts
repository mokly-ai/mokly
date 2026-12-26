import { createHash } from "node:crypto";

import { digestStates, failedLookups } from "./failed-lookups.js";
import type { FailedLookups } from "./failed-lookups.js";
import type { ViteInputs } from "./vite-plugin.js";

/**
 * The files that a failed Vite bundle read, looked for, or got as a report of a plugin. `inputs`
 * holds each graph that the bundle started, also one whose setup failed.
 */
export async function viteLookups(
  inputs: Iterable<ViteInputs>,
): Promise<FailedLookups> {
  const lookups: FailedLookups = {};
  for (const { paths, files, pluginInputs, setupRecord } of inputs) {
    const digests = new Map<string, string | null | undefined>([
      ...(setupRecord?.failedReads() ?? []),
      ...pluginInputs,
    ]);
    for (const [file, bytes] of files)
      digests.set(file, createHash("sha256").update(bytes).digest("hex"));
    Object.assign(lookups, failedLookups(paths, await digestStates(digests)));
  }
  return lookups;
}
