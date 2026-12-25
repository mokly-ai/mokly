import path from "node:path";
import { fileURLToPath } from "node:url";

import { ConfigInputs } from "./config-inputs.js";
import { mappedCandidates } from "./mapped-paths.js";
import { mappedFiles, resolutionExtensions } from "./mapped-selection.js";
import type { ModulePaths } from "./module-paths.js";
import { parsePackageJson } from "./package-json.js";
import { inside } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { pnpFileNames } from "./pnp-files.js";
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

/** Next.js takes the first config file from its directory upward. */
export function probeNextConfig(
  record: SetupRecord,
  { sourceRoot }: ModulePaths,
  directory: string,
): void {
  while (inside(sourceRoot, directory)) {
    for (const name of nextConfigNames)
      if (present(record.probe(path.join(directory, name)))) return;
    const parent = path.dirname(directory);
    if (parent === directory) return;
    directory = parent;
  }
}

export function pathImport(specifier: string): boolean {
  return /^\.\.?(?:\/|$)/.test(specifier) || path.isAbsolute(specifier);
}

/** Record each file that esbuild tries for an import of a config, up to its result. */
export class ConfigImportProbes {
  private readonly physical = new PhysicalInputs();
  private readonly configs: ConfigInputs;

  constructor(
    private readonly record: SetupRecord,
    private readonly paths: ModulePaths,
  ) {
    this.configs = new ConfigInputs(this.physical, paths, false);
  }

  relative(specifier: string, directory: string): void {
    const base = path.resolve(directory, specifier);
    this.record.folderSettings(path.dirname(base));
    this.target(base);
  }

  /** The targets that the TypeScript settings of the importer map the name to. */
  mapped(specifier: string, directory: string): void {
    for (const settings of [this.configs.scope(directory)].flat())
      for (const base of mappedCandidates(settings, specifier))
        if (this.target(base)) break;
    if (!this.configs.readable)
      this.record.notes.add(
        `Mokly cannot read the whole "extends" chain of the TypeScript configuration that a Vite setup uses for the import of "${specifier}", so it can miss a new file that takes over this import. Restart Mokly after such an edit.`,
      );
    for (const [file, input] of this.physical.inputs)
      if (input.kind === "file") this.record.settingRead(file, input.digest);
      else if (input.kind === "absent") this.record.settingRead(file, null);
      else if (input.kind === "link") this.record.probe(file);
  }

  private target(base: string): boolean {
    const files = (file: string) =>
      mappedFiles(file, []).some((name) => present(this.record.probe(name)));
    const indexes = (folder: string) =>
      resolutionExtensions([]).some((extension) =>
        present(this.record.probe(path.join(folder, "index" + extension))),
      );
    if (files(base)) return true;
    const main = mainTarget(this.record, base);
    if (main !== undefined && (files(main) || indexes(main))) return true;
    return indexes(base);
  }
}

/** Record each repository file that Node tries for a path import, up to its result. */
export function probeNodeImport(
  record: SetupRecord,
  paths: ModulePaths,
  specifier: string,
  parentURL: string | undefined,
  required: boolean,
): void {
  const base = importedPath(specifier, parentURL, required);
  if (base === undefined || !paths.repositoryOwned(base)) return;
  const file = (name: string) => {
    if (!present(record.probeNative(name))) return false;
    record.moduleScope(name);
    return true;
  };
  if (!required) {
    file(base);
    return;
  }
  const extensions = [".js", ".json", ".node"];
  const files = (name: string) =>
    ["", ...extensions].some((extension) => file(name + extension));
  const indexes = (folder: string) =>
    extensions.some((extension) =>
      file(path.join(folder, "index" + extension)),
    );
  if (files(base)) return;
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
  // An installed module imports only installed files by path, and it has many imports.
  if (!parentURL?.startsWith("file:") || parentURL.includes("/node_modules/"))
    return;
  return required
    ? path.resolve(path.dirname(fileURLToPath(parentURL)), specifier)
    : fileURLToPath(new URL(specifier, parentURL));
}

function mainTarget(record: SetupRecord, folder: string): string | undefined {
  const bytes = record.setting(path.join(folder, "package.json"));
  if (!bytes) return;
  try {
    const [main] = parsePackageJson(bytes.toString("utf8")).values("main");
    if (typeof main === "string" && main) return path.resolve(folder, main);
  } catch {
    // The loader of the import reports an invalid manifest.
  }
}

function present(found: Probe | null): boolean {
  return found?.kind === "file";
}
