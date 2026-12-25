import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import type { StorybookInputs } from "./storybook-inputs.js";
import type { EnvSelection } from "./vite-base-env.js";

// Storybook's setup replaces these functions of `fs` to record its own reads.
const { readFileSync, statSync } = fs;

/** The dotenv file that one candidate gave to the setup, with its digest or absence. */
export interface EnvRead extends EnvSelection {
  name: string;
  digest: string | null;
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
  /** The real path of each lookup candidate, or `null` for an absent one. */
  readonly probes = new Map<string, string | null>();
  readonly env = new Map<string, EnvRead>();
  /** Each dotenv file that Storybook's setup can read. */
  readonly storybookEnv = new Set<string>();
  /** The first path whose reads gave different results. */
  changed: string | undefined;
  private readonly missed = new Set<string>();
  private readonly folders = new Set<string>();

  constructor(private readonly paths: ModulePaths) {}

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
    const real = this.probes.get(file) ?? file;
    return typeof (this.files.get(file) ?? this.files.get(real)) === "string";
  }

  /** Record the bytes of a lookup setting, and return them on the first read. */
  setting(file: string): Buffer | null {
    let bytes: Buffer | null = null;
    try {
      if (statSync(file, { throwIfNoEntry: false })?.isFile())
        bytes = readFileSync(file);
    } catch (error) {
      if (!missingFile(error)) throw error;
    }
    this.settingRead(
      file,
      bytes && createHash("sha256").update(bytes).digest("hex"),
    );
    return bytes;
  }

  settingRead(file: string, digest: string | null): void {
    if (this.names(file)) this.observe(this.settings, file, digest);
  }

  /** Record the settings of a folder and of each folder above it in the source root. */
  folderSettings(directory: string): void {
    const { sourceRoot } = this.paths;
    while (inside(sourceRoot, directory) && !this.folders.has(directory)) {
      this.folders.add(directory);
      for (const name of settingNames) this.setting(path.join(directory, name));
      directory = path.dirname(directory);
    }
  }

  probe(file: string): string | null {
    const real = realPath(file);
    if (this.names(file)) this.observe(this.probes, file, real);
    return real;
  }

  /** A config can create the file of an import that failed, and import it again. */
  probeAgain(file: string): string | null {
    if (this.missed.delete(file)) this.probes.delete(file);
    const known = this.probes.has(file);
    const real = this.probe(file);
    if (real === null && !known) this.missed.add(file);
    return real;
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

  /** The files that a load read, for the direct lookup of Storybook's framework. */
  storybookInputs(): StorybookInputs {
    return new Map(
      [...this.files].flatMap(([file, digest]) =>
        digest === undefined ? [] : [[file, new Set([digest])]],
      ),
    );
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
    if (prior === undefined) reads.set(file, value);
    else if (prior !== value)
      this.changed ??= logical(this.paths.sourceRoot, file);
  }
}

/** The real path of a candidate, or `null` when it does not exist. */
export function realPath(file: string): string | null {
  try {
    return fs.realpathSync.native(file);
  } catch (error) {
    if (missingFile(error)) return null;
    throw error;
  }
}
