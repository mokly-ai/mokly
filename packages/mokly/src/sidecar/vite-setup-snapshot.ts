import { createHash } from "node:crypto";
import type { Dirent } from "node:fs";
import path from "node:path";

import type { ViteEnvInput } from "../generated/sidecar/ViteEnvInput.js";

import type { ModulePaths } from "./module-paths.js";
import { logical } from "./path-scope.js";
import { directorySnapshots, metadataPath } from "./resolution-inputs.js";
import { INSTALLED_INPUT_PREFIX } from "./source-dependencies.js";
import { FreshViteWorker } from "./vite-errors.js";
import type { VitePostcssLookup } from "./vite-postcss-lookup.js";
import type { ResolvedFiles } from "./vite-resolved-files.js";
import { setupCandidate, setupChanged } from "./vite-setup-input.js";
import type { SetupInput } from "./vite-setup-input.js";
import type { SetupOutputs } from "./vite-setup-outputs.js";
import { reached, sameProbe } from "./vite-setup-record.js";
import type { Probe, SetupRecord } from "./vite-setup-record.js";
import type { ViteSetup } from "./vite-setup.js";
import type { ViteEnv } from "./vite-working-env.js";

export interface SetupFiles {
  record: SetupRecord;
  lookupDirectories: ReadonlySet<string>;
  /** The dotenv files that Vite and Storybook read for the setup. */
  envFiles: string[];
  env: ViteEnv;
  rebuild: string[];
  postcss: VitePostcssLookup;
}

interface SetupObservations {
  /** The files whose bytes are part of the setup. */
  configuration: Map<string, SetupInput>;
  /** The files that decide a lookup of the config load. */
  settings: Map<string, SetupInput>;
  /** What each lookup candidate reaches, or `null` for an absent one. */
  probes: Map<string, Probe | null>;
  env: Map<string, ViteEnvInput>;
  postcss: SetupInput[];
  rebuild: SetupInput[];
  lookupDirectories: Map<string, string[]>;
  /** The files that the setup can also write, so their change is no failure. */
  resolved: ResolvedFiles;
  outputs: SetupOutputs;
}

/** A changed list fails the compile, so a new socket or FIFO stays out of it. */
const setupFile = (entry: Dirent) => entry.isFile() || entry.isSymbolicLink();

/** Read each input that the record of a setup names, as it is now. */
export async function setupSnapshot(
  files: SetupFiles,
  paths: ModulePaths,
): Promise<SetupSnapshot> {
  const { record } = files;
  const lookupDirectories = await directorySnapshots(
    new Set(
      await Promise.all(
        [...files.lookupDirectories].map((file) => metadataPath(paths, file)),
      ),
    ),
    setupFile,
  );
  return setupEvidence({
    configuration: await inputs(record.files.keys(), async (file) => {
      const physical = await metadataPath(paths, file);
      return setupCandidate(paths.metadataName(physical), physical);
    }),
    settings: await inputs(record.settings.keys(), (file) =>
      setupCandidate(paths.metadataName(file), file),
    ),
    probes: new Map(
      [...record.probes.keys()].map((file) => [file, reached(file)]),
    ),
    env: await files.env.snapshot(files.envFiles),
    postcss: await files.postcss.snapshot(),
    rebuild: await rebuildInputs(files.rebuild, paths),
    lookupDirectories,
    resolved: record.resolved,
    outputs: record.outputs,
  });
}

/**
 * Describe a loaded setup by the bytes that its loaders read. An input without a
 * read keeps its state after the load. A `rebuild` file and a PostCSS candidate
 * keep their state before the load.
 */
export async function recordedSetup(
  files: SetupFiles,
  rebuild: SetupInput[],
  paths: ModulePaths,
): Promise<SetupSnapshot> {
  const { record } = files;
  await record.outputs.drop(record);
  const current = await setupSnapshot(files, paths);
  const recorded = (
    inputs: Map<string, SetupInput>,
    digests: ReadonlyMap<string, string | null | undefined>,
  ) =>
    new Map(
      [...inputs].map(([file, input]) => {
        const digest = digests.get(file);
        return [file, digest === undefined ? input : { ...input, digest }];
      }),
    );
  const state = setupEvidence({
    configuration: recorded(current.configuration, record.files),
    settings: recorded(current.settings, record.settings),
    probes: new Map(record.probes),
    env: new Map(
      [...current.env].map(([candidate, input]) => {
        const read = record.env.get(candidate);
        if (!read) return [candidate, input];
        const { file, digest, working } = read;
        return [candidate, { ...input, file, digest, working }];
      }),
    ),
    postcss: await files.postcss.initial,
    rebuild,
    lookupDirectories: current.lookupDirectories,
    resolved: record.resolved,
    outputs: record.outputs,
  });
  if (record.changed !== undefined) setupChanged(record.changed);
  if (record.appeared) throw new FreshViteWorker();
  verifySnapshot(state, current, paths);
  return state;
}

export function setupEvidence(observed: SetupObservations) {
  const { probes, env, lookupDirectories, resolved, outputs } = observed;
  // A FIFO at an absent candidate gives the setup nothing to read.
  const settings = [...observed.settings.values()].map(({ name, digest }) => ({
    name,
    digest,
  }));
  const inputs = [
    ...observed.configuration.values(),
    ...observed.postcss,
    ...observed.rebuild,
  ];
  const envInputs = [...env.values()];
  const stamp = JSON.stringify([
    inputs,
    envInputs,
    settings,
    [...probes],
    [...lookupDirectories],
  ]);
  const canonical = new Map<string, Set<string | null>>();
  for (const { name, digest } of [
    ...resolved.reads,
    ...inputs,
    ...settings,
    ...envInputs.filter((input) => input.render),
  ]) {
    const logical = name.startsWith(INSTALLED_INPUT_PREFIX)
      ? name.slice(INSTALLED_INPUT_PREFIX.length)
      : name;
    const versions = canonical.get(logical) ?? new Set<string | null>();
    versions.add(digest);
    canonical.set(logical, versions);
  }
  const pairs = [...canonical].sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  );
  const digest = createHash("sha256")
    .update(
      JSON.stringify([
        ...pairs.map(([name, versions]) => [name, [...versions].sort()]),
        ...[...outputs.texts].sort(),
      ]),
    )
    .digest("hex");
  return {
    ...observed,
    stamp,
    /** An input that a loader read has the last place, because its state decides. */
    get inputs(): SetupInput[] {
      return [...resolved.inputs, ...inputs];
    },
    envInputs,
    digest,
  };
}

export type SetupSnapshot = ReturnType<typeof setupEvidence>;

export function rebuildInputs(files: string[], paths: ModulePaths) {
  return Promise.all(
    files.map(async (name) =>
      setupCandidate(
        name,
        await metadataPath(paths, path.resolve(paths.sourceRoot, name)),
      ),
    ),
  );
}

async function inputs(
  files: Iterable<string>,
  input: (file: string) => Promise<SetupInput>,
): Promise<Map<string, SetupInput>> {
  return new Map(
    await Promise.all(
      [...files].map(async (file) => [file, await input(file)] as const),
    ),
  );
}

export async function verifySetup(
  setup: ViteSetup,
  paths: ModulePaths,
): Promise<void> {
  verifySnapshot(setup.state, await setupSnapshot(setup.files, paths), paths);
}

/** Name the first input whose state differs from the state that a setup used. */
function verifySnapshot(
  prior: SetupSnapshot,
  current: SetupSnapshot,
  paths: ModulePaths,
): void {
  if (prior.stamp === current.stamp) return;
  for (const [file, probe] of prior.probes)
    if (!sameProbe(current.probes.get(file), probe))
      setupChanged(logical(paths.sourceRoot, file));
  verifyInputs(
    [...prior.configuration.values()],
    [...current.configuration.values()],
  );
  for (const [file, { name, digest }] of prior.settings)
    if (current.settings.get(file)?.digest !== digest) setupChanged(name);
  for (const [candidate, input] of prior.env) {
    const checked = current.env.get(candidate);
    if (
      checked?.file !== input.file ||
      checked.digest !== input.digest ||
      checked.working !== input.working
    )
      setupChanged(input.name);
  }
  verifyInputs(prior.postcss, current.postcss);
  verifyInputs(prior.rebuild, current.rebuild);
  for (const [file, names] of prior.lookupDirectories)
    if (
      JSON.stringify(names) !==
      JSON.stringify(current.lookupDirectories.get(file))
    )
      setupChanged(paths.metadataName(file));
  setupChanged("the setup inputs");
}

function verifyInputs(
  previous: readonly SetupInput[],
  current: readonly SetupInput[],
): void {
  const now = new Map(current.map((input) => [input.name, input]));
  for (const { name, file, digest } of previous) {
    const input = now.get(name);
    if (!input || input.file !== file || input.digest !== digest)
      setupChanged(name);
  }
}
