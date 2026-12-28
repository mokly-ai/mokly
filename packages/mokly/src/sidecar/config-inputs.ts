import path from "node:path";

import { ExtendsBases } from "./config-extends.js";
import { jsonObject } from "./config-json.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import type { PhysicalInputs } from "./physical-inputs.js";

export interface PathSettings {
  baseUrl?: string;
  /** Every written `paths` key, also one without targets. */
  pathKeys?: string[];
  paths?: { directory: string; targets: Record<string, string[]> };
}

/** Native expansion uses the top-level configuration after inherited settings merge. */
export function configPath(value: string, directory: string): string {
  return value.startsWith("${configDir}")
    ? path.resolve(directory, "./" + value.slice("${configDir}".length))
    : value;
}

/** Capture nearest configurations and every supported extends target before resolution. */
export class ConfigInputs {
  readable = true;
  readonly bases: ExtendsBases;
  /** Each configuration file that selected a scope, present or absent. */
  readonly files = new Set<string>();
  private readonly scopes = new Map<string, PathSettings[] | undefined>();
  private readonly manifests = new Set<string>();
  private readonly candidates = new Set<string>();
  private readonly configs = new ConfigChain(
    {
      bases: (extension, directory) => this.bases.read(extension, directory),
      read: (file, inherited) => {
        const json = this.inputs.json(
          file,
          inherited || path.basename(file) === "jsconfig.json",
        );
        if (!json) throw new Error("missing configuration");
        const canonical = this.inputs.canonicalFile(file);
        if (!canonical) throw new Error("missing configuration path");
        return { json, directory: path.dirname(canonical) };
      },
    },
    pathSettings,
  );

  constructor(
    private readonly inputs: PhysicalInputs,
    private readonly paths: ModulePaths,
    private readonly strict = true,
    listed = true,
  ) {
    this.bases = new ExtendsBases(inputs, paths.configurationDirectory, listed);
  }

  /** Every mapping that esbuild can use for imports of a folder. */
  scope(directory: string): PathSettings[] {
    return this.settings(directory) ?? [{}];
  }

  /** The mappings of a folder, or nothing for a chain that Mokly cannot read. */
  settings(directory: string): PathSettings[] | undefined {
    if (!this.inputs.complete) return undefined;
    if (!this.scopes.has(directory)) {
      let result: PathSettings[] | undefined;
      try {
        result = this.configuration(directory);
      } catch {
        // The flags below keep the safe fallback.
      }
      if (!result) {
        this.readable = false;
        if (this.strict) this.inputs.complete = false;
      }
      this.scopes.set(directory, result);
    }
    return this.scopes.get(directory);
  }

  manifest(directory: string): void {
    if (!this.inputs.complete || this.manifests.has(directory)) return;
    this.manifests.add(directory);
    const value = this.inputs.file(
      path.join(directory, "package.json"),
      this.aboveSourceRoot(directory),
    );
    const parent = path.dirname(directory);
    if (value && value.kind !== "file" && parent !== directory)
      this.manifest(parent);
  }

  private aboveSourceRoot(directory: string): boolean {
    return (
      directory !== this.paths.sourceRoot &&
      inside(directory, this.paths.sourceRoot)
    );
  }

  private configuration(directory: string): PathSettings[] | undefined {
    this.candidateInputs(directory);
    if (directory.split(path.sep).includes("node_modules")) return [{}];
    for (const name of ["tsconfig.json", "jsconfig.json"]) {
      const file = path.join(directory, name);
      const value = this.inputs.file(file, name === "jsconfig.json");
      this.files.add(file);
      if (value?.kind === "file") {
        return this.configs.read(file).map((settings) => ({
          ...settings,
          ...(settings.baseUrl === undefined
            ? {}
            : { baseUrl: configPath(settings.baseUrl, directory) }),
          ...(settings.paths
            ? {
                paths: {
                  ...settings.paths,
                  targets: Object.fromEntries(
                    Object.entries(settings.paths.targets).map(
                      ([pattern, values]) => [
                        pattern,
                        values.map((value) => configPath(value, directory)),
                      ],
                    ),
                  ),
                },
              }
            : {}),
        }));
      }
    }
    const parent = path.dirname(directory);
    return parent === directory ? [{}] : this.settings(parent);
  }

  private candidateInputs(directory: string): void {
    if (this.candidates.has(directory)) return;
    this.candidates.add(directory);
    const ts = this.inputs.file(
      path.join(directory, "tsconfig.json"),
      this.aboveSourceRoot(directory),
    );
    const js = this.inputs.file(path.join(directory, "jsconfig.json"), true);
    const outside =
      !inside(this.paths.sourceRoot, directory) &&
      !this.paths.dependencyDirectory(directory);
    if (outside && (ts?.kind === "file" || js?.kind === "file")) return;
    const parent = path.dirname(directory);
    if (parent !== directory && this.inputs.complete)
      this.candidateInputs(parent);
  }
}

/** One chain can have several results when a package lookup has several present bases. */
const VARIANT_LIMIT = 16;

interface ConfigFiles {
  /** Each base file that an `extends` value can select, or `undefined` for none. */
  bases(extension: string, directory: string): Array<string | undefined>;
  read(
    file: string,
    inherited: boolean,
  ): { json: Record<string, unknown>; directory: string };
}

/** Merge the requested options in the order and scope of a tsconfig chain, for each possible base. */
export class ConfigChain<T extends object> {
  private readonly configs = new Map<string, Partial<T>[]>();

  constructor(
    private readonly files: ConfigFiles,
    private readonly options: (
      values: Record<string, unknown>,
      directory: string,
    ) => T,
    private readonly unreadableOptions?: Partial<T>,
  ) {}

  read(file: string, chain: string[] = []): Partial<T>[] {
    if (chain.includes(file) || chain.length >= 32)
      throw new Error("configuration extends cycle or limit");
    let result = this.configs.get(file);
    if (!result) {
      result = this.readConfig(file, [...chain, file]);
      this.configs.set(file, result);
    }
    return result;
  }

  private readConfig(file: string, chain: string[]): Partial<T>[] {
    const { json, directory } = this.files.read(file, chain.length > 1);
    let variants: Partial<T>[] = [{}];
    const extensions =
      json.extends === undefined
        ? []
        : Array.isArray(json.extends)
          ? json.extends
          : [json.extends];
    for (const extension of extensions) {
      const inherited = this.inherited(extension, directory, chain);
      variants = distinct(
        variants.flatMap((settings) =>
          inherited.map((base) => ({ ...settings, ...base })),
        ),
      );
    }
    if (json.compilerOptions === undefined) return variants;
    if (!jsonObject(json.compilerOptions))
      throw new Error("unsupported compiler options");
    const options = this.options(json.compilerOptions, directory);
    return distinct(variants.map((settings) => ({ ...settings, ...options })));
  }

  private inherited(
    extension: unknown,
    directory: string,
    chain: string[],
  ): Partial<T>[] {
    try {
      if (typeof extension !== "string")
        throw new Error("unsupported configuration extends");
      const variants = distinct(
        this.files
          .bases(extension, directory)
          .flatMap((file) =>
            file === undefined ? [{}] : this.read(file, chain),
          ),
      );
      if (variants.length > 1 && this.unreadableOptions !== undefined)
        throw new Error("several configuration extends results");
      return variants;
    } catch (error) {
      if (this.unreadableOptions !== undefined) return [this.unreadableOptions];
      throw error;
    }
  }
}

function distinct<T extends object>(variants: T[]): T[] {
  const values = new Map(
    variants.map((settings) => [
      JSON.stringify(
        Object.entries(settings).sort(([a], [b]) => (a < b ? -1 : 1)),
      ),
      settings,
    ]),
  );
  if (values.size > VARIANT_LIMIT)
    throw new Error("configuration extends variant limit");
  return [...values.values()];
}

function pathSettings(
  options: Record<string, unknown>,
  directory: string,
): PathSettings {
  const settings: PathSettings = {};
  if (options.baseUrl !== undefined) {
    if (typeof options.baseUrl !== "string")
      throw new Error("unsupported baseUrl");
    settings.baseUrl = options.baseUrl.startsWith("${configDir}")
      ? options.baseUrl
      : path.resolve(directory, options.baseUrl);
  }
  if (options.paths !== undefined) {
    if (!jsonObject(options.paths)) throw new Error("unsupported paths");
    const targets: Record<string, string[]> = {};
    for (const [pattern, values] of Object.entries(options.paths)) {
      if (
        pattern.split("*").length > 2 ||
        !Array.isArray(values) ||
        !values.every(
          (value): value is string =>
            typeof value === "string" && value.split("*").length <= 2,
        )
      )
        throw new Error("unsupported paths targets");
      // esbuild has no entry for a pattern without targets.
      if (!values.length) continue;
      Object.defineProperty(targets, pattern, {
        value: values,
        enumerable: true,
      });
    }
    settings.pathKeys = Object.keys(options.paths);
    settings.paths = { directory, targets };
  }
  return settings;
}
