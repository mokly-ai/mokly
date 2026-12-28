import path from "node:path";

import { PackageJson } from "./package-json.js";
import { ancestorNodeModules } from "./package-lookup.js";
import { packageMapTargets, packageTarget } from "./package-map.js";
import type { PhysicalInputs } from "./physical-inputs.js";
import { pnpFiles } from "./pnp-files.js";
import { packageName } from "./specifier.js";

/** A file that an `extends` value can select. esbuild always selects a present file of a certain form. */
export interface ExtendsCandidate {
  file: string;
  certain: boolean;
}

/**
 * List every file that esbuild can read for an `extends` value of a
 * configuration in `directory`, or throw for a value that this list cannot
 * cover. A package name gives each `node_modules` level, each `exports` target
 * under each condition, each `tsconfig` field, and each written file name.
 */
export function* extendsCandidates(
  extension: string,
  directory: string,
  manifest: (file: string) => PackageJson | undefined,
): Generator<ExtendsCandidate> {
  if (namesPath(extension)) {
    const written = /^\.\.?$/.test(extension)
      ? extension + "/tsconfig.json"
      : extension;
    const file = located(directory, written);
    yield { file, certain: true };
    if (!file.endsWith(".json")) yield { file: file + ".json", certain: true };
    return;
  }
  const name = packageName(extension);
  if (!/^(?:@[^/]*\/[^/]|[^@/.])/.test(name) || /[\\%]/.test(extension))
    throw new Error("unsupported configuration extends");
  for (const root of ancestorNodeModules(directory)) {
    const pkg = path.join(root, name);
    const json = manifest(path.join(pkg, "package.json"));
    const requested = "." + extension.slice(name.length);
    for (const value of json?.values("exports") ?? []) {
      if (!exported(value, requested)) continue;
      for (const { target } of packageMapTargets(value, requested)) {
        // esbuild and Node can decode an escape in different ways.
        if (target.includes("%"))
          throw new Error("unsupported configuration extends");
        yield { file: packageTarget(pkg, target), certain: false };
      }
    }
    const fields = (json?.values("tsconfig") ?? [])
      .filter((field) => typeof field === "string" && field !== "")
      .map((field) => located(pkg, String(field)));
    const written = located(root, extension);
    for (const base of [written, ...fields]) {
      const certain = fields.length
        ? fields.length === 1 && base === fields[0]
        : true;
      yield { file: path.join(base, "tsconfig.json"), certain };
      yield { file: base, certain };
      yield { file: base + ".json", certain };
    }
  }
}

/** A map without subpath keys describes the package root only. */
function exported(value: unknown, requested: string): boolean {
  return (
    requested === "." ||
    (value instanceof PackageJson &&
      value.entries.some(([key]) => key.startsWith(".")))
  );
}

/** Whether an `extends` value names a file by its path, not by its package. */
export function namesPath(extension: string): boolean {
  return path.isAbsolute(extension) || /^\.\.?(?:\/|$)/.test(extension);
}

/**
 * The file name that esbuild forms for a written value. It cleans a relative
 * value as text, as Node does. It uses an absolute value as written, so the
 * filesystem reads each segment. Node can give another name for an absolute
 * value with an empty, `.`, or `..` segment, or without a Windows drive.
 */
function located(directory: string, value: string): string {
  if (!path.isAbsolute(value)) return path.resolve(directory, value);
  const [root, ...segments] = value.split(path.sep === "\\" ? /[\\/]/ : "/");
  if (
    (path.sep === "\\" && !root) ||
    segments.some((segment) => /^\.{0,2}$/.test(segment))
  )
    throw new Error("unsupported configuration extends");
  return path.resolve(value);
}

/** Find the present base files of `extends` values, and record what can change them. */
export class ExtendsBases {
  /** Each file whose content or absence can change a base file. */
  readonly files = new Set<string>();

  constructor(
    private readonly inputs: PhysicalInputs,
    private readonly configurationDirectory: string,
    /** Whether the evidence holds the members of a folder that esbuild skips. */
    private readonly listed: boolean,
  ) {}

  /** Each present base file, and `undefined` when esbuild can find none. */
  read(extension: string, directory: string): Array<string | undefined> {
    if (!namesPath(extension)) this.withoutPnp(directory);
    const present = new Set<string | undefined>();
    const directories = new Set<string>();
    const parents = new Set<string>();
    let found = false;
    const regular = (file: string): boolean => {
      if (this.inputs.canonicalDirectory(file) !== undefined) {
        if (this.listed) this.inputs.directory(file);
        directories.add(file);
        return false;
      }
      this.files.add(file);
      const value = this.inputs.file(file);
      if (!this.inputs.complete)
        throw new Error("configuration extends evidence limit");
      if (value?.kind !== "file") return false;
      this.inputs.file(file, true);
      parents.add(path.dirname(file));
      return true;
    };
    for (const { file, certain } of extendsCandidates(
      extension,
      directory,
      (file) => (regular(file) ? this.inputs.packageJson(file) : undefined),
    ))
      if (regular(file)) {
        present.add(file);
        found ||= certain;
      }
    // A folder can become a file. A file that it holds shows this change.
    for (const folder of directories)
      if (!parents.has(folder)) this.files.add(folder);
    if (!found) present.add(undefined);
    return [...present];
  }

  /** A PnP registry replaces the folder lookup, so its packages stay unlisted. */
  private withoutPnp(directory: string): void {
    for (const start of [directory, this.configurationDirectory])
      for (const { file, present } of pnpFiles(start)) {
        if (present) throw new Error("unsupported configuration extends");
        this.files.add(file);
        this.inputs.file(file);
      }
  }
}
