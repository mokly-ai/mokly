import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { ConfigInputs } from "./config-inputs.js";
import { mappedCandidates } from "./mapped-paths.js";
import {
  mappedFiles,
  resolutionExtensions,
  rewrittenFiles,
} from "./mapped-selection.js";
import type { ModulePaths } from "./module-paths.js";
import { packageImport, packageImportTarget } from "./package-import-target.js";
import { parsePackageJson } from "./package-json.js";
import type { PackageJson } from "./package-json.js";
import { inside } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { pnpFileNames } from "./pnp-files.js";
import { bareSpecifier, withoutSuffix } from "./specifier.js";
import { loaderImport, nameQuery, nodeFile } from "./vite-node-files.js";
import type { Probe, SetupRecord } from "./vite-setup-record.js";

const nextConfigNames = [
  "next.config.js",
  "next.config.mjs",
  "next.config.ts",
  "next.config.mts",
];

/**
 * The fixed names that the config load can find in the configuration directory
 * and in the root of the setup: the Yarn PnP files, the markers of Vite's
 * workspace root, and the Next.js config.
 */
const lookupNames = [
  ...pnpFileNames,
  "pnpm-workspace.yaml",
  "lerna.json",
  "deno.json",
  "deno.jsonc",
  ...nextConfigNames,
];

/** Record what native code can read in a folder before the config loads. */
export function recordLookupFolder(
  record: SetupRecord,
  directory: string,
): void {
  record.folderSettings(directory);
  for (const name of lookupNames) record.probe(path.join(directory, name));
}

/** Next.js takes the first config file from its directory upward. Some versions read it unseen. */
export function probeNextConfig(
  record: SetupRecord,
  { sourceRoot }: ModulePaths,
  directory: string,
): void {
  while (inside(sourceRoot, directory)) {
    for (const name of nextConfigNames) {
      const file = path.join(directory, name);
      if (present(record.probe(file))) return record.sample(file);
    }
    const parent = path.dirname(directory);
    if (parent === directory) return;
    directory = parent;
  }
}

export function pathImport(specifier: string): boolean {
  return /^\.\.?(?:\/|$)/.test(specifier) || path.isAbsolute(specifier);
}

/** Node's `require` and esbuild look for such a path only inside the folder. */
export function folderImport(specifier: string): boolean {
  return /(?:^|\/)\.{0,2}$/.test(specifier);
}

/** Record each file that esbuild tries for an import of a config, up to its result. */
export class ConfigImportProbes {
  private readonly physical = new PhysicalInputs();
  private readonly configs: ConfigInputs;

  constructor(
    private readonly record: SetupRecord,
    private readonly paths: ModulePaths,
  ) {
    this.configs = new ConfigInputs(this.physical, paths, false, false);
  }

  relative(specifier: string, directory: string): void {
    const base = path.resolve(directory, specifier);
    this.record.folderSettings(path.dirname(base));
    this.target(base, folderImport(specifier));
  }

  packageImport(
    specifier: string,
    directory: string,
    condition: "import" | "require",
  ): void {
    const target = importTarget(
      this.record,
      this.paths,
      specifier,
      directory,
      new Set(["node", condition]),
    );
    if (target === undefined) return;
    for (const file of [target, ...rewrittenFiles(target)])
      if (present(this.record.probe(file))) return;
  }

  /** The targets that the TypeScript settings of the importer map the name to. */
  mapped(specifier: string, directory: string): void {
    for (const settings of [this.configs.scope(directory)].flat())
      for (const base of mappedCandidates(settings, specifier))
        if (this.target(base)) break;
    if (!this.configs.readable && this.record.loopedSettings)
      this.record.reusable = false;
    else if (!this.configs.readable)
      this.record.notes.add(
        `Mokly cannot read the whole "extends" chain of the TypeScript configuration that a Vite setup uses for the import of "${specifier}", so it can miss a new file that takes over this import. Restart Mokly after such an edit.`,
      );
    for (const [file, input] of this.physical.inputs)
      if (input.kind === "file") this.record.settingRead(file, input.digest);
      else if (input.kind === "absent" || input.kind === "noFile")
        this.record.settingRead(file, null);
      else if (input.kind === "link") this.record.probe(file);
    // A folder in the place of a base file gives way when a file replaces it.
    for (const file of this.configs.bases.files)
      if (this.physical.canonicalDirectory(file) !== undefined)
        this.record.settingRead(file, null);
  }

  private target(base: string, folderOnly = false): boolean {
    const files = (file: string) =>
      mappedFiles(file, []).some((name) => present(this.record.probe(name)));
    const indexes = (folder: string) =>
      resolutionExtensions([]).some((extension) =>
        present(this.record.probe(path.join(folder, "index" + extension))),
      );
    if (!folderOnly && files(base)) return true;
    const main = mainTarget(this.record, base);
    if (main !== undefined && (files(main) || indexes(main))) return true;
    return indexes(base);
  }
}

/**
 * Record each repository file that Node tries for a path or `#` import, up to its result. With
 * `scoped`, also record the manifests that decide the format of the result. Return the package
 * name that a `#` import leads to.
 */
export function probeNodeImport(
  record: SetupRecord,
  paths: ModulePaths,
  specifier: string,
  parentURL: string | undefined,
  conditions: ReadonlySet<string>,
  scoped = true,
): string | undefined {
  const mapped = specifier.startsWith("#");
  const required = conditions.has("require");
  // `tsx` tries TypeScript files too, and its query is no part of a file name.
  const compiled = loaderImport(specifier, parentURL);
  const target = mapped
    ? repositoryModule(parentURL) &&
      importTarget(
        record,
        paths,
        compiled ? withoutSuffix(specifier, nameQuery(specifier)) : specifier,
        path.dirname(fileURLToPath(parentURL)),
        conditions,
        nodeTarget,
      )
    : importedPath(specifier, parentURL, required);
  if (mapped && target && bareSpecifier(target)) return target;
  const base =
    target && compiled ? nodeFile(pathToFileURL(target).href) : target;
  if (!base || !paths.repositoryOwned(base)) return;
  const file = (name: string) => {
    if (!present(record.probeNative(name))) return false;
    if (scoped) record.moduleScope(name);
    return true;
  };
  if (mapped || !(required || compiled)) {
    file(base);
    return;
  }
  const native = [".js", ".json", ".node"];
  const extensions = compiled ? [...native, ".ts", ".tsx", ".jsx"] : native;
  // The order of `tsx` depends on the name, so each of its candidates counts.
  const any = (names: string[]) =>
    compiled ? names.map(file).includes(true) : names.some(file);
  const extended = (name: string) => extensions.map((suffix) => name + suffix);
  const files = (name: string) =>
    any(compiled ? [...rewrittenFiles(name), name] : [name]) ||
    (compiled && name.endsWith(".js") && file(name + "x")) ||
    any(extended(name));
  const indexes = (folder: string) => any(extended(path.join(folder, "index")));
  if (!folderImport(specifier) && files(base)) return;
  const main = mainTarget(record, base);
  if (main !== undefined && (files(main) || indexes(main))) return;
  indexes(base);
}

function importedPath(
  specifier: string,
  parentURL: string | undefined,
  required: boolean,
): string | undefined {
  if (specifier.startsWith("file:")) return fileURLToPath(specifier);
  if (!pathImport(specifier)) return;
  if (path.isAbsolute(specifier)) return specifier;
  if (!repositoryModule(parentURL)) return;
  return required
    ? path.resolve(path.dirname(fileURLToPath(parentURL)), specifier)
    : fileURLToPath(new URL(specifier, parentURL));
}

/** An installed module imports only installed files by path, and it has many imports. */
function repositoryModule(url: string | undefined): url is string {
  return !!url?.startsWith("file:") && !url.includes("/node_modules/");
}

function importTarget(
  record: SetupRecord,
  { sourceRoot }: ModulePaths,
  specifier: string,
  directory: string,
  conditions: ReadonlySet<string>,
  select = packageImportTarget,
): string | undefined {
  while (inside(sourceRoot, directory)) {
    const bytes = record.setting(path.join(directory, "package.json"));
    if (bytes) {
      const json = manifest(bytes);
      return json && select(directory, json, specifier, conditions);
    }
    const parent = path.dirname(directory);
    if (parent === directory) return;
    directory = parent;
  }
}

/**
 * The file or the package name of a `#` import. Node reads the target as an address, so its query
 * is no part of the file name.
 */
function nodeTarget(
  ...[directory, json, specifier, conditions]: Parameters<
    typeof packageImportTarget
  >
): string | undefined {
  const target = packageImport(json, specifier, conditions);
  if (!target?.startsWith("./"))
    return target && bareSpecifier(target) ? target : undefined;
  try {
    return fileURLToPath(new URL(target, pathToFileURL(directory + path.sep)));
  } catch {
    // Node reports a target that names no file.
    return undefined;
  }
}

function mainTarget(record: SetupRecord, folder: string): string | undefined {
  const bytes = record.setting(path.join(folder, "package.json"));
  const [main] = (bytes && manifest(bytes)?.values("main")) ?? [];
  if (typeof main === "string" && main) return path.resolve(folder, main);
}

function manifest(bytes: Buffer): PackageJson | undefined {
  try {
    return parsePackageJson(bytes.toString("utf8"));
  } catch {
    // The loader of the import reports an invalid manifest.
  }
}

function present(found: Probe | null): boolean {
  return found?.kind === "file";
}
