import path from "node:path";

import { extendsCandidates, namesPath } from "./config-extends.js";
import { ConfigChain, configPath } from "./config-inputs.js";
import { jsonObject, parseJson } from "./config-json.js";
import { parsePackageJson } from "./package-json.js";
import type { PackageJson } from "./package-json.js";
import { inside, sourceFile } from "./path-scope.js";
import { pnpFileNames } from "./pnp-files.js";

/** A present file, with the canonical folder that it has on the selected side. */
export interface LayoutFile {
  directory: string;
  text: string;
}

export interface LayoutFiles {
  /** The configuration directory of the catalogue on the selected side. */
  readonly configurationDirectory: string;
  /** Read a file by its path on the selected side, also below `node_modules`. */
  configuration(file: string): LayoutFile | undefined;
  /** Whether a repository path is a regular file. */
  present(file: string): boolean;
  /** Record a file or its absence as an input of the bundle. */
  metadata(file: string): void;
}

export interface LayoutFolders {
  outDir: string;
  rootDir: string;
}

interface PackageLayouts {
  /** Each layout in the order that a target tries it. `undefined` is the convention. */
  folders: Array<LayoutFolders | undefined>;
  inputs: Set<string>;
}

type LayoutOptions = Partial<Record<keyof LayoutFolders, string | undefined>>;

const optionKeys = ["rootDir", "outDir"] as const;

/** Read `outDir` and `rootDir` of workspace packages from their `tsconfig.json` chains. */
export class WorkspaceLayouts {
  private readonly packages = new Map<string, PackageLayouts>();

  constructor(
    private readonly root: string,
    private readonly files: LayoutFiles,
  ) {}

  /**
   * A chain with a shared configuration gives two layouts: with its shared
   * folders, and then without them. A bundler can build `src` to `dist` while
   * the shared folders serve only the type check.
   */
  read(pkg: string): PackageLayouts {
    let layouts = this.packages.get(pkg);
    if (!layouts) {
      const chain = new LayoutChain(this.root, this.files, true);
      const folders = [chain.folders(pkg)];
      const inputs = chain.inputs;
      if (chain.shared)
        folders.push(
          new LayoutChain(this.root, this.files, false, inputs).folders(pkg),
        );
      layouts = { folders, inputs };
      this.packages.set(pkg, layouts);
    }
    return layouts;
  }
}

/** One read of a chain, with or without the references to shared configurations. */
class LayoutChain {
  /** Whether the chain has a reference to a shared configuration. */
  shared = false;
  private readonly configs = new ConfigChain<LayoutOptions>(
    {
      bases: (extension, directory) => this.bases(extension, directory),
      read: (file) => {
        const found = this.file(file);
        if (!found) throw new Error("missing workspace configuration");
        const json = parseJson(found.text);
        if (!jsonObject(json))
          throw new Error("invalid workspace configuration");
        return { json, directory: found.directory };
      },
    },
    layoutOptions,
    { rootDir: undefined, outDir: undefined },
  );

  constructor(
    private readonly root: string,
    private readonly files: LayoutFiles,
    private readonly followShared: boolean,
    readonly inputs = new Set<string>(),
  ) {}

  folders(pkg: string): LayoutFolders | undefined {
    const config = path.join(pkg, "tsconfig.json");
    if (!this.file(config)) return undefined;
    try {
      const [options] = this.configs.read(config);
      if (options?.rootDir === undefined || options.outDir === undefined)
        return undefined;
      const rootDir = configPath(options.rootDir, pkg);
      const outDir = configPath(options.outDir, pkg);
      return inside(pkg, rootDir) && inside(pkg, outDir)
        ? { rootDir, outDir }
        : undefined;
    } catch {
      return undefined;
    }
  }

  private bases(extension: string, directory: string): string[] {
    const file = path.resolve(directory, extension);
    const local = this.followShared
      ? /^\.\.?\//.test(extension) && sourceFile(this.root, file)
      : /^\.(?!\.?$)/.test(extension);
    if (local) return [this.file(file) ? file : file + ".json"];
    if (!this.followShared)
      throw new Error("shared workspace configuration extends");
    this.shared = true;
    if (!namesPath(extension) && this.plugAndPlay(directory))
      throw new Error("unsupported configuration extends");
    const present: string[] = [];
    for (const { file, certain } of extendsCandidates(
      extension,
      directory,
      (manifest) => this.manifest(manifest),
    )) {
      if (!this.file(file)) continue;
      present.push(file);
      if (certain) break;
    }
    if (!present.length) throw new Error("missing workspace configuration");
    return present;
  }

  private file(file: string): LayoutFile | undefined {
    if (!this.followShared && !sourceFile(this.root, file)) return undefined;
    this.inputs.add(file);
    return this.files.configuration(file);
  }

  /** The last value of a repeated key counts, as in every manifest read of this rule. */
  private manifest(file: string): PackageJson | undefined {
    const found = this.file(file);
    if (!found) return undefined;
    try {
      const json: unknown = JSON.parse(found.text.replace(/^\uFEFF/, ""));
      return parsePackageJson(JSON.stringify(json));
    } catch {
      return undefined;
    }
  }

  /** A PnP registry replaces the folder lookup of packages. */
  private plugAndPlay(directory: string): boolean {
    for (const start of [directory, this.files.configurationDirectory])
      for (
        let current = start;
        inside(this.root, current);
        current = path.dirname(current)
      ) {
        if (
          sourceFile(this.root, current) &&
          pnpFileNames.some((name) =>
            this.files.present(path.join(current, name)),
          )
        )
          return true;
        if (current === path.dirname(current)) break;
      }
    return false;
  }
}

function layoutOptions(
  values: Record<string, unknown>,
  directory: string,
): LayoutOptions {
  const options: LayoutOptions = {};
  for (const key of optionKeys) {
    if (!Object.hasOwn(values, key)) continue;
    const value = values[key];
    options[key] =
      typeof value !== "string"
        ? undefined
        : value.startsWith("${configDir}")
          ? value
          : path.resolve(directory, value);
  }
  return options;
}
