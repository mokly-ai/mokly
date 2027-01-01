import { createHash } from "node:crypto";

import { outdatedLateInputs, settleLateInputs } from "./vite-late-inputs.js";
import { currentViteReportDigest } from "./vite-plugin-inputs.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { RequestWrites } from "./vite-request-writes.js";
import type { ViteSetup } from "./vite-setup.js";

/** Stands for the unknown bytes before a write. No digest equals it. */
const writtenDigest = "written";

/** A setup with the files that its last bundle read. */
export interface CheckedSetup extends ViteSetup {
  snapshot?: { files: ReadonlyMap<string, Uint8Array> };
}

/** What the files of a stylesheet's nested transforms did while its request ran. */
interface NestedChanges {
  /** The files that are no input of the stylesheet, because a plugin writes them again. */
  rewritten: Set<string>;
  /** The files whose report holds the earlier state that the stylesheet can use. */
  replaced: Set<string>;
}

/**
 * Report the files whose text the hooks of a stylesheet took through
 * `transformRequest`, because Vite does not read a kept module again. A file that
 * changed during the request keeps its earlier state in the report, so a rebuild
 * follows. An expected change stays out of the report, as a plugin can write the file
 * in each request. Two stylesheets that write one file would otherwise compile each
 * other again without end. Without `writes` no rebuild follows, and each change
 * counts as expected.
 */
export async function recordNestedInputs(
  { pluginReports: { nested }, stylesheetValues, snapshot }: CheckedSetup,
  { files, pluginInputs }: ViteInputs,
  id: string,
  dependencies: ReadonlyMap<string, string | null>,
  writes: RequestWrites | undefined,
): Promise<NestedChanges> {
  const changes: NestedChanges = { rewritten: new Set(), replaced: new Set() };
  for (const file of nested.stylesheetFiles(id, stylesheetValues)) {
    if (dependencies.has(file)) continue;
    const loaded = files.get(file);
    const bytes = loaded ?? snapshot?.files.get(file);
    const kept =
      (loaded ? undefined : nested.reported.get(file)) ??
      (bytes && contentDigest(bytes));
    const now = await currentViteReportDigest(file);
    if (kept === undefined || now === undefined) continue;
    nested.reported.set(file, kept);
    const changed = now !== kept || !!writes?.rewrote(file);
    if (changed && writes?.expects(file)) changes.rewritten.add(file);
    else if (!changed) pluginInputs.set(file, kept);
    else if (writes) {
      pluginInputs.set(file, kept);
      changes.replaced.add(file);
    }
  }
  return changes;
}

/**
 * Keep the nested files that a failed request loaded first, because `recordNestedInputs`
 * did not run. `written` tells whether a file changed after the request started. A hook
 * can write a file before it loads it, so the loaded bytes do not show that change.
 */
export function keepLoadedInputs(
  { pluginReports: { nested }, stylesheetValues }: ViteSetup,
  { files }: ViteInputs,
  written: (file: string) => boolean,
): void {
  for (const file of nested.files(stylesheetValues)) {
    const loaded = files.get(file);
    if (loaded && !nested.reported.has(file))
      nested.reported.set(
        file,
        written(file) ? writtenDigest : contentDigest(loaded),
      );
  }
}

/** The nested files of a setup whose kept state is not the state now. */
export async function outdatedNestedInputs({
  pluginReports: { nested },
}: ViteSetup): Promise<string[]> {
  const outdated: string[] = [];
  for (const [file, digest] of nested.reported) {
    const now = await currentViteReportDigest(file);
    if (now !== undefined && now !== digest) outdated.push(file);
  }
  return outdated;
}

/**
 * Take the state now of each nested file, or of those that `expects` gives. A plugin of
 * another setup can also write the file. A kept module with an expected change then
 * reads the file again.
 */
export async function settleNestedInputs(
  setup: ViteSetup,
  expects?: (file: string) => boolean,
): Promise<void> {
  const { nested } = setup.pluginReports;
  settleLateInputs(expects);
  const outdated = await outdatedNestedInputs(setup);
  const settled = outdated.filter((file) => !expects || expects(file));
  for (const file of settled)
    nested.reported.set(file, (await currentViteReportDigest(file)) ?? null);
  if (expects && settled.length) nested.invalidate(setup.server);
}

/** Whether an edit changed a file whose text a kept module or a plugin can hold. */
export async function nestedInputsChanged(
  { pluginReports: { nested }, stylesheetValues }: ViteSetup,
  events: ReadonlyMap<string, unknown>,
): Promise<boolean> {
  if (outdatedLateInputs().length) return true;
  for (const file of nested.files(stylesheetValues))
    if (events.has(file)) return true;
  for (const [file, digest] of nested.reported)
    if ((await currentViteReportDigest(file)) !== digest) return true;
  return false;
}

function contentDigest(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
