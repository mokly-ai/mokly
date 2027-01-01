import { createHash } from "node:crypto";
import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { digestStates, failedLookups } from "./failed-lookups.js";
import type { FailedLookups } from "./failed-lookups.js";
import { pathState } from "./file-states.js";
import type { ModulePaths } from "./module-paths.js";
import { storybookLinks } from "./storybook-links.js";
import { lateInputs } from "./vite-late-inputs.js";
import type { ViteInputs } from "./vite-plugin.js";
import { partStorybookFolders } from "./vite-setups.js";

/**
 * The files that a failed Vite request read, looked for, or got as a report of a plugin. `inputs`
 * holds each graph that the request started, also one whose setup failed. The links on the way to
 * each Storybook folder of `params` count too, because another target can select a good setup.
 * `request` holds what the request read outside its graphs, and `installed` the digests of the
 * files that stand for the installation.
 */
export async function viteLookups(
  inputs: Iterable<ViteInputs>,
  params: BundleParams,
  request: ModulePaths,
  installed: ReadonlyMap<string, string | null> = new Map(),
): Promise<FailedLookups> {
  const root = params.sourceRoot;
  const folders = partStorybookFolders(params);
  const links = await storybookLinks(root, folders);
  const lookups: FailedLookups = Object.fromEntries(
    Object.values(links)
      .flatMap((passed) => Object.keys(passed))
      .map((link) => [link, pathState(path.join(root, link))]),
  );
  for (const { paths, files, pluginInputs, setupReads } of inputs) {
    const digests = new Map<string, string | null | undefined>([
      ...(setupReads?.() ?? []),
      ...lateInputs(paths),
      ...pluginInputs,
    ]);
    for (const [file, bytes] of files)
      digests.set(file, createHash("sha256").update(bytes).digest("hex"));
    Object.assign(lookups, failedLookups(paths, await digestStates(digests)));
  }
  // A file that changed after one of the reads keeps `null`.
  const read = await digestStates(installed);
  for (const [name, state] of Object.entries(failedLookups(request, read)))
    if (lookups[name] !== null) lookups[name] = state;
  return lookups;
}
