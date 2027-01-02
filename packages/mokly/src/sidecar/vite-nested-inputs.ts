import { createHash } from "node:crypto";

import type { Environment } from "vite";

import { outdatedLateInputs, settleLateInputs } from "./vite-late-inputs.js";
import { currentViteReportDigest } from "./vite-plugin-inputs.js";
import type { VitePluginReports } from "./vite-plugin-inputs.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { RequestWrites } from "./vite-request-writes.js";
import { excludeRebuildFiles } from "./vite-setup.js";
import type { ViteSetup } from "./vite-setup.js";
import { wroteDigest } from "./vite-written-inputs.js";

/** Stands for the unknown bytes before a write. No digest equals it. */
const writtenDigest = "written";

/** A setup with the files that its last bundle read. */
export interface CheckedSetup extends ViteSetup {
  snapshot?: { files: ReadonlyMap<string, Uint8Array> };
}

/** What the files of nested transforms did while a request ran. */
interface NestedChanges {
  /** The files that are no input of the request, because a plugin writes them again. */
  rewritten: Set<string>;
  /** The files whose report holds the earlier state that the request can use. */
  replaced: Set<string>;
}

/** Give the request each reported file of a module, except the files that it read itself. */
export function keepViteReports(
  reports: VitePluginReports,
  { pluginInputs }: ViteInputs,
  environment: Environment,
  id: string,
  reads: readonly string[] = [],
): void {
  for (const [file, digest] of reports.forModule(environment, id))
    if (!reads.includes(file) && !pluginInputs.has(file))
      pluginInputs.set(file, digest);
}

/**
 * Give a failed request also the files that the plugins reported for nested modules. A
 * plugin can have kept a module of an earlier request, and its text can be the cause.
 */
export async function keepFailedReports(
  { pluginReports: reports }: Pick<ViteSetup, "pluginReports">,
  input: ViteInputs,
  environment: Environment,
  id: string,
): Promise<void> {
  keepViteReports(reports, input, environment, id);
  for (const files of reports.ofModules(reports.nested.ids))
    for (const [file, digest] of files)
      if (!input.pluginInputs.has(file) && !(await wroteReport(file, files)))
        input.pluginInputs.set(file, digest);
}

/**
 * Whether the process wrote a file after a hook reported it. Such a plugin writes the file
 * in each request, so a rebuild would not end before each stylesheet had one. The report
 * then takes the state now.
 */
async function wroteReport(
  file: string,
  reports: Map<string, string | null>,
): Promise<boolean> {
  const now = await currentViteReportDigest(file);
  if (now == null || now === reports.get(file)) return false;
  if (!(await wroteDigest(file, now))) return false;
  reports.set(file, now);
  return true;
}

/** Read each file once while one check compares the kept states. */
function currentStates(): typeof currentViteReportDigest {
  const states = new Map<string, ReturnType<typeof currentViteReportDigest>>();
  return (file) => {
    const state = states.get(file) ?? currentViteReportDigest(file);
    states.set(file, state);
    return state;
  };
}

/**
 * Report a file of a nested transform with its `kept` state. A file that changed during
 * the request keeps its earlier state in the report, so a rebuild follows. An expected
 * change stays out of the report, as a plugin can write the file in each request. Two
 * stylesheets that write one file would otherwise compile each other again without end.
 * Without `writes` no rebuild follows, and each change counts as expected.
 */
function keepNestedInput(
  file: string,
  kept: string | null,
  now: string | null,
  pluginInputs: ViteInputs["pluginInputs"],
  { rewritten, replaced }: NestedChanges,
  writes: RequestWrites | undefined,
): void {
  const changed = now !== kept || !!writes?.rewrote(file);
  if (changed && writes?.expects(file)) rewritten.add(file);
  else if (changed && writes) {
    pluginInputs.set(file, kept);
    replaced.add(file);
  } else if (!changed && !replaced.has(file)) pluginInputs.set(file, kept);
}

/**
 * Report the files whose text the hooks of a stylesheet took through
 * `transformRequest`, and the files that the plugins reported for these modules, because
 * Vite does not read a kept module again.
 */
export async function recordNestedInputs(
  { pluginReports, stylesheetValues, snapshot }: CheckedSetup,
  { files, pluginInputs }: ViteInputs,
  id: string,
  dependencies: ReadonlyMap<string, string | null>,
  writes: RequestWrites | undefined,
): Promise<NestedChanges> {
  const { nested } = pluginReports;
  const changes: NestedChanges = { rewritten: new Set(), replaced: new Set() };
  const state = currentStates();
  const modules = nested.ofStylesheets(id);
  const sources = nested.files(stylesheetValues, modules);
  for (const file of sources) {
    if (dependencies.has(file)) continue;
    const loaded = files.get(file);
    const bytes = loaded ?? snapshot?.files.get(file);
    const kept =
      (loaded ? undefined : nested.reported.get(file)) ??
      (bytes && contentDigest(bytes));
    const now = await state(file);
    if (kept === undefined || now === undefined) continue;
    nested.reported.set(file, kept);
    keepNestedInput(file, kept, now, pluginInputs, changes, writes);
  }
  for (const reports of pluginReports.ofModules(modules))
    for (const [file, kept] of reports) {
      if (dependencies.has(file) || sources.has(file)) continue;
      const now = await state(file);
      if (await wroteReport(file, reports)) changes.rewritten.add(file);
      else if (now !== undefined)
        keepNestedInput(file, kept, now, pluginInputs, changes, writes);
    }
  return changes;
}

/**
 * Add the files that the plugins reported for nested modules to the inputs of a bundle.
 * The core shares an input between all documents unless a lookup of a module tried the
 * same file, such as a `package.json`. So the digest of the setup holds them too.
 */
export async function recordBundleReports(
  { setup, input }: { setup: CheckedSetup; input: ViteInputs },
  graph: {
    metadata: {
      inputs: Record<string, string | null>;
      metadataInputs: Record<string, string | null>;
    };
    pluginSources: string[];
    setupDigest: string;
  },
  writes: RequestWrites | undefined,
): Promise<void> {
  const { pluginReports } = setup;
  const { inputs, metadataInputs } = graph.metadata;
  const reported: ViteInputs["pluginInputs"] = new Map();
  const changes: NestedChanges = { rewritten: new Set(), replaced: new Set() };
  const state = currentStates();
  for (const reports of pluginReports.ofModules(
    pluginReports.nested.ofBundles(),
  ))
    for (const [file, kept] of reports) {
      if (Object.hasOwn(metadataInputs, input.paths.metadataName(file)))
        continue;
      const now = await state(file);
      if (await wroteReport(file, reports)) changes.rewritten.add(file);
      else if (now !== undefined)
        keepNestedInput(file, kept, now, reported, changes, writes);
    }
  if (!reported.size) return;
  const names: [string, string | null][] = [];
  for (const [file, digest] of reported) {
    const name = input.paths.metadataName(file);
    metadataInputs[name] = inputs[file] = digest;
    names.push([name, digest]);
    if (digest !== null) graph.pluginSources.push(input.paths.name(file));
  }
  excludeRebuildFiles(setup, new Set(graph.pluginSources));
  graph.setupDigest = createHash("sha256")
    .update(JSON.stringify([graph.setupDigest, names.sort()]))
    .digest("hex");
}

/**
 * Keep the nested files that a failed request loaded or reported first, because
 * `recordNestedInputs` did not run. `written` tells whether a file changed after the
 * request started. A hook can write a file before it loads it, so the loaded bytes do not
 * show that change.
 */
export function keepLoadedInputs(
  { pluginReports, stylesheetValues }: ViteSetup,
  { files }: ViteInputs,
  written: (file: string) => boolean,
): void {
  const { nested } = pluginReports;
  for (const file of nested.files(stylesheetValues)) {
    const loaded = files.get(file);
    if (loaded && !nested.reported.has(file))
      nested.reported.set(
        file,
        written(file) ? writtenDigest : contentDigest(loaded),
      );
  }
  for (const reports of pluginReports.ofModules(nested.ids))
    for (const file of reports.keys())
      if (written(file)) reports.set(file, writtenDigest);
}

/** The nested files of a setup whose kept state is not the state now. */
export async function outdatedNestedInputs(
  setup: ViteSetup,
): Promise<string[]> {
  const outdated = new Set<string>();
  for await (const [file, now] of changedNestedInputs(setup))
    if (now !== undefined) outdated.add(file);
  return [...outdated];
}

/** Each nested file with a new state, which is nothing for a path that is no file now. */
async function* changedNestedInputs({
  pluginReports,
}: ViteSetup): AsyncGenerator<[string, string | null | undefined]> {
  const { nested } = pluginReports;
  const state = currentStates();
  for (const kept of [nested.reported, ...pluginReports.ofModules(nested.ids)])
    for (const [file, digest] of kept) {
      const now = await state(file);
      if (now !== digest) yield [file, now];
    }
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
  const { pluginReports } = setup;
  const { nested } = pluginReports;
  settleLateInputs(expects);
  const outdated = await outdatedNestedInputs(setup);
  const settled = outdated.filter((file) => !expects || expects(file));
  for (const file of settled) {
    const now = (await currentViteReportDigest(file)) ?? null;
    for (const kept of [
      nested.reported,
      ...pluginReports.ofModules(nested.ids),
    ])
      if (kept.has(file)) kept.set(file, now);
  }
  if (expects && settled.length) nested.invalidate(setup.server);
}

/** Whether an edit changed a file whose text a kept module or a plugin can hold. */
export async function nestedInputsChanged(
  setup: ViteSetup,
  events: ReadonlyMap<string, unknown>,
): Promise<boolean> {
  if (outdatedLateInputs().length) return true;
  const { nested } = setup.pluginReports;
  for (const file of nested.files(setup.stylesheetValues))
    if (events.has(file)) return true;
  for await (const _changed of changedNestedInputs(setup)) return true;
  return false;
}

function contentDigest(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
