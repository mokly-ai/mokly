import { createHash } from "node:crypto";

import { currentViteReportDigest } from "./vite-plugin-inputs.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { ViteSetup } from "./vite-setup.js";

/** A setup with the files that its last bundle read. */
export interface CheckedSetup extends ViteSetup {
  snapshot?: { files: ReadonlyMap<string, Uint8Array> };
}

/**
 * Report the files whose text the hooks of a stylesheet took through
 * `transformRequest`, because Vite does not read a kept module again. A file that
 * changed since the check before the request stays out of the report, as a plugin can
 * write it in each request. Two stylesheets that write one file would otherwise
 * compile each other again without end. The check of the next request starts from
 * the state now.
 */
export async function recordNestedInputs(
  { pluginReports: { nested }, stylesheetValues, snapshot }: CheckedSetup,
  { files, pluginInputs }: ViteInputs,
  id: string,
  dependencies: ReadonlyMap<string, string | null>,
): Promise<void> {
  for (const file of nested.stylesheetFiles(id, stylesheetValues)) {
    if (dependencies.has(file)) continue;
    const loaded = files.get(file);
    if (loaded) {
      nested.reported.set(file, contentDigest(loaded));
      continue;
    }
    const kept = snapshot?.files.get(file);
    const before = nested.reported.get(file) ?? (kept && contentDigest(kept));
    const now = await currentViteReportDigest(file);
    if (before === undefined || now === undefined) continue;
    nested.reported.set(file, now);
    if (now === before) pluginInputs.set(file, now);
  }
}

/** Take the state after a stylesheet request, which can write a file of another setup. */
export async function settleNestedInputs({
  pluginReports: { nested },
}: ViteSetup): Promise<void> {
  for (const file of nested.reported.keys()) {
    const now = await currentViteReportDigest(file);
    if (now !== undefined) nested.reported.set(file, now);
  }
}

/** Whether an edit changed a file whose text a kept module or a plugin can hold. */
export async function nestedInputsChanged(
  { pluginReports: { nested }, stylesheetValues }: ViteSetup,
  events: ReadonlyMap<string, unknown>,
): Promise<boolean> {
  for (const file of nested.files(stylesheetValues))
    if (events.has(file)) return true;
  for (const [file, digest] of nested.reported)
    if ((await currentViteReportDigest(file)) !== digest) return true;
  return false;
}

function contentDigest(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
