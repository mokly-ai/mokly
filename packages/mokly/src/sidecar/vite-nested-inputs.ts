import { createHash } from "node:crypto";

import { currentViteReportDigest } from "./vite-plugin-inputs.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { ViteSetup } from "./vite-setup.js";

/** A setup with the files that its worker compares with the disk before each request. */
export interface CheckedSetup extends ViteSetup {
  snapshot?: { files: ReadonlyMap<string, Uint8Array> };
  stylesheets: ReadonlyMap<
    string,
    { dependencies: ReadonlyMap<string, string | null> }
  >;
}

/**
 * Add the files whose text the hooks of a stylesheet took through
 * `transformRequest` to its `dependencies`, which the worker checks before each
 * request. Vite does not read a kept module again, so the request reports its file
 * here. A plugin can write the file in each request, so it takes its state at the
 * end, and no write starts a fresh worker. The result names each file that changed
 * since the check, with that state.
 */
export async function recordNestedInputs(
  { pluginReports, stylesheetValues, ...setup }: CheckedSetup,
  { files, paths, pluginInputs }: ViteInputs,
  id: string,
  dependencies: Map<string, string | null>,
): Promise<Record<string, string | null>> {
  const changed: Record<string, string | null> = {};
  for (const file of pluginReports.nested.filesOf(id, stylesheetValues)) {
    if (dependencies.has(file)) continue;
    const bytes = files.get(file);
    const read = bytes ? contentDigest(bytes) : checkedDigest(setup, file);
    if (read === undefined) continue;
    const end = bytes ? read : await currentViteReportDigest(file);
    if (end === undefined) continue;
    dependencies.set(file, end);
    if (!bytes) pluginInputs.set(file, end);
    if (end !== read) changed[paths.metadataName(file)] = end;
  }
  return changed;
}

/** The state that the check before the request found, or `undefined` without a check. */
function checkedDigest(
  { snapshot, stylesheets }: Pick<CheckedSetup, "snapshot" | "stylesheets">,
  file: string,
): string | null | undefined {
  for (const { dependencies } of stylesheets.values()) {
    const digest = dependencies.get(file);
    if (digest !== undefined) return digest;
  }
  const bytes = snapshot?.files.get(file);
  return bytes && contentDigest(bytes);
}

function contentDigest(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
