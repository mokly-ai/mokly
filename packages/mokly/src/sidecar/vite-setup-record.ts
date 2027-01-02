import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";

import { missingFile } from "./file-digests.js";
import { loopedLink } from "./looped-links.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import type { StorybookInputs } from "./storybook-inputs.js";
import type { EnvSelection } from "./vite-base-env.js";
import type { BundleSources } from "./vite-config-errors.js";
import { ResolvedFiles } from "./vite-resolved-files.js";
import { SetupOutputs } from "./vite-setup-outputs.js";

// Storybook's setup replaces these functions of `fs` to record its own reads.
const { readFileSync, statSync } = fs;

/** The dotenv file that one candidate gave to the setup, with its digest or absence. */
export interface EnvRead extends EnvSelection {
  name: string;
  digest: string | null;
}

/** What a lookup candidate reaches: its real path, and the kind of the entry there. */
export interface Probe {
  real: string;
  kind: "file" | "directory" | "other";
}

/** The manifests and compiler settings that decide how a config import resolves. */
const settingNames = ["package.json", "tsconfig.json", "jsconfig.json"];

/**
 * The one record of what a setup read, taken at each read. The setup digest, the
 * metadata inputs, and the reuse stamp come from it.
 */
export class SetupRecord {
  /** The digest of each setup file, or `undefined` for a candidate that nothing read. */
  readonly files = new Map<string, string | null | undefined>();
  /** The digest of each file that decides a lookup without being a part of the setup. */
  readonly settings = new Map<string, string | null>();
  /** What each lookup candidate reaches, or `null` for an absent one. */
  readonly probes = new Map<string, Probe | null>();
  /** The real target of each link on the path of a lookup candidate. */
  readonly links = new Map<string, string>();
  readonly env = new Map<string, EnvRead>();
  /** The authored sources of each config bundle, by its config file, until the setup starts. */
  readonly bundles = new Map<string, BundleSources>();
  /** The modules of the loads that have a record of their own, for an error that names one. */
  readonly loaded = new Set<string>();
  readonly outputs: SetupOutputs;
  /** The files that `require.resolve` found. */
  readonly resolved: ResolvedFiles;
  /**
   * The first state of each file that Storybook's setup opened to read, by its real path. Only a
   * file that the setup also found is an input, because Mokly sees no other use of these reads.
   */
  readonly opened = new Map<string, string>();
  /** Each dotenv file that Storybook's setup can read. */
  readonly storybookEnv = new Set<string>();
  /** The first path whose reads gave different results. */
  changed: string | undefined;
  /** Whether a file appeared between two native lookups of the same candidate. */
  appeared = false;
  /** Whether a request can keep the setup, because the record holds each candidate. */
  reusable = true;
  /** The gaps of this record that an author must know. */
  readonly notes = new Set<string>();

  constructor(private readonly paths: ModulePaths) {
    this.outputs = new SetupOutputs(paths);
    this.resolved = new ResolvedFiles(paths);
  }

  /** Keep a file that the setup can read as an input, also when nothing reads it. */
  candidate(file: string): void {
    if (!this.files.has(file)) this.files.set(file, undefined);
  }

  read(file: string, digest: string | null | undefined): void {
    if (digest === undefined) this.candidate(file);
    else this.observe(this.files, file, digest);
  }

  /** Whether a loader gave the bytes of a file, also through a link, to the record. */
  wasRead(file: string): boolean {
    const real = this.probes.get(file)?.real ?? file;
    return typeof (this.files.get(file) ?? this.files.get(real)) === "string";
  }

  /**
   * Whether a module of the repository, outside `node_modules`, is a part of the setup: a loader
   * read it, or a source map names it as the source of generated code that a loader read.
   */
  authored(file: string, mapped: boolean): boolean {
    return (
      this.paths.repositoryOwned(file) &&
      (this.wasRead(file) ||
        this.loaded.has(file) ||
        (mapped && reached(file)?.kind === "file"))
    );
  }

  /**
   * Record a setup file before its loader reads it, when Mokly cannot see that
   * read. The check after the load then finds each later edit.
   */
  sample(file: string): void {
    this.read(file, digestOf(fileBytes(file)));
  }

  /** Record the bytes of a lookup setting, and return them. */
  setting(file: string): Buffer | null {
    const bytes = fileBytes(file);
    this.settingRead(file, digestOf(bytes));
    return bytes;
  }

  /** Whether a setting that the load read is a link that leads back to itself. */
  get loopedSettings(): boolean {
    for (const [file, digest] of this.settings)
      if (digest === null && loopedLink(file)) return true;
    return false;
  }

  settingRead(file: string, digest: string | null): void {
    if (this.names(file)) this.observe(this.settings, file, digest);
  }

  /** Record the settings of a folder and of each folder above it in the source root. */
  folderSettings(directory: string, names = settingNames): void {
    const { sourceRoot } = this.paths;
    while (inside(sourceRoot, directory)) {
      for (const name of names) {
        const file = path.join(directory, name);
        if (!this.settings.has(file)) this.setting(file);
      }
      const parent = path.dirname(directory);
      if (parent === directory) return;
      directory = parent;
    }
  }

  /** Node uses only the manifests above a module for its format and its imports. */
  moduleScope(file: string): void {
    this.folderSettings(path.dirname(file), ["package.json"]);
  }

  probe(file: string): Probe | null {
    const found = reached(file);
    if (!this.names(file)) return found;
    if (found && found.real !== file) this.linked(file);
    const prior = this.probes.get(file);
    if (prior === undefined) this.probes.set(file, found);
    else if (!sameProbe(prior, found))
      this.changed ??= logical(this.paths.sourceRoot, file);
    return found;
  }

  /**
   * A config can create the file of an import that failed, and import it again.
   * The setup then holds two states of the file, so a new process must load it.
   */
  probeNative(file: string): Probe | null {
    if (this.probes.get(file) === null) {
      const found = reached(file);
      if (found) {
        this.appeared = true;
        return found;
      }
    }
    return this.probe(file);
  }

  envRead(candidate: string, read: EnvRead): void {
    const prior = this.env.get(candidate);
    if (!prior) this.env.set(candidate, read);
    else if (
      prior.file !== read.file ||
      prior.working !== read.working ||
      prior.digest !== read.digest
    )
      this.changed ??= read.name;
  }

  /**
   * The selected file of each lookup, the links on its path, and the settings and candidates
   * that reached no file, for a live reuse check.
   */
  selections(): ReuseEvidence["inputs"] {
    const inputs: ReuseEvidence["inputs"] = {};
    for (const [file, digest] of this.settings)
      if (digest === null) inputs[file] = { kind: "noFile" };
    for (const [file, probe] of this.probes)
      if (probe === null || probe.kind === "directory")
        inputs[file] = { kind: "noFile" };
    for (const probe of this.probes.values())
      if (probe?.kind === "file") inputs[probe.real] = { kind: "filePath" };
    for (const [file, target] of this.links)
      inputs[file] = { kind: "link", target };
    return inputs;
  }

  /** The files that a load read, for the direct lookup of Storybook's framework. */
  storybookInputs(): StorybookInputs {
    return new Map(
      [...this.files].flatMap(([file, digest]) =>
        digest === undefined ? [] : [[file, new Set([digest])]],
      ),
    );
  }

  /** Each file that a failed setup read or looked for, with its digest or absence. */
  *failedReads(): Generator<[string, string | null | undefined]> {
    yield* this.resolved.failed;
    for (const [file, probe] of this.probes)
      if (!probe) yield [file, null];
      else if (probe.kind === "file") yield [file, undefined];
    yield* this.settings;
    yield* this.files;
    for (const { file, digest } of this.env.values())
      if (file !== null) yield [file, digest];
  }

  private linked(file: string): void {
    const parent = path.dirname(file);
    if (parent === file) return;
    const folder = realPath(parent);
    const real = realPath(file);
    if (folder === null || real === null) return;
    if (folder !== parent) this.linked(parent);
    const entry = path.join(folder, path.basename(file));
    if (real !== entry && this.names(entry)) this.links.set(entry, real);
  }

  /** Only a path inside the allowed roots has a logical name. */
  private names(file: string): boolean {
    return (
      inside(this.paths.sourceRoot, file) ||
      this.paths.dependencyDirectory(file) !== undefined
    );
  }

  private observe<T>(
    reads: Map<string, T | null | undefined>,
    file: string,
    value: T | null,
  ): void {
    const prior = reads.get(file);
    const made = this.outputs.read(file, prior === undefined, prior === value);
    if (prior === undefined) reads.set(file, value);
    else if (prior !== value && !made)
      this.changed ??= logical(this.paths.sourceRoot, file);
  }
}

function fileBytes(file: string): Buffer | null {
  try {
    return statSync(file, { throwIfNoEntry: false })?.isFile()
      ? readFileSync(file)
      : null;
  } catch (error) {
    if (missingFile(error) || loopedLink(file)) return null;
    throw error;
  }
}

function digestOf(bytes: Buffer | null): string | null {
  return bytes && createHash("sha256").update(bytes).digest("hex");
}

/** What a candidate reaches now, or `null` when it does not exist. */
export function reached(file: string): Probe | null {
  const real = realPath(file);
  const stat =
    real === null ? undefined : statSync(real, { throwIfNoEntry: false });
  if (real === null || !stat) return null;
  return {
    real,
    kind: stat.isFile() ? "file" : stat.isDirectory() ? "directory" : "other",
  };
}

export function sameProbe(
  left: Probe | null | undefined,
  right: Probe | null | undefined,
): boolean {
  return left?.real === right?.real && left?.kind === right?.kind;
}

function realPath(file: string): string | null {
  try {
    return fs.realpathSync.native(file);
  } catch (error) {
    if (missingFile(error) || loopedLink(file)) return null;
    throw error;
  }
}
