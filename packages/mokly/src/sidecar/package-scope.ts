import fs from "node:fs/promises";
import path from "node:path";

import { jsonObject, parseEsbuildConfig } from "./config-json.js";
import type { MetadataFact } from "./metadata-proof.js";
import { parsePackageJson } from "./package-json.js";

const manifestFields = ["type", "sideEffects", "main", "module"] as const;

/** The fields of the nearest package.json that esbuild applies to a file. */
interface Manifest {
  directory: string;
  type: unknown;
  sideEffects: unknown;
  main: unknown;
  module: unknown;
}

/**
 * The per-file settings that esbuild's own resolver attaches and a resolve
 * callback result does not: the nearest package.json `type` and
 * `sideEffects`, the nearest tsconfig.json or jsconfig.json outside
 * node_modules, and the fallback path of a package with only a `module`
 * entry. The rules follow esbuild's resolver.
 */
export class PackageScope {
  private readonly manifests = new Map<string, Promise<Manifest | undefined>>();
  private readonly indexes = new Map<string, Promise<ReadonlySet<string>>>();
  private readonly configurations = new Map<string, Promise<boolean>>();
  private readonly configurationFiles = new Map<string, string | undefined>();
  private readonly matchers = new Map<
    Manifest,
    Array<(file: string) => boolean>
  >();

  /** esbuild's `sideEffects` value for a file that it resolved itself. */
  async sideEffects(file: string): Promise<boolean> {
    const manifest = await this.manifest(path.dirname(file));
    if (!manifest) return true;
    if (manifest.sideEffects === false) return false;
    if (!Array.isArray(manifest.sideEffects)) return true;
    const lookup = file.replaceAll("\\", "/");
    return this.patterns(manifest).some((matches) => matches(lookup));
  }

  /**
   * Without configured main fields, esbuild resolves an import of a package
   * that has a `module` field and no usable `main` field to the `module`
   * file, and keeps the package's index file as a fallback. It switches the
   * import to that index file when another import loads it. A resolve
   * callback result has no fallback, so a native import that ends at such an
   * index file may differ from the full path. The index file can be a link, so
   * the folder is the one that the import names.
   */
  async moduleFallback(
    file: string,
    folder = path.dirname(file),
  ): Promise<boolean> {
    const manifest = await this.manifest(folder);
    // esbuild reads a main field only when it is a non-empty string.
    const field = (value: unknown) => typeof value === "string" && value !== "";
    return (
      manifest?.directory === folder &&
      field(manifest.module) &&
      !field(manifest.main) &&
      (await this.indexFiles(folder)).has(file)
    );
  }

  private indexFiles(folder: string): Promise<ReadonlySet<string>> {
    let files = this.indexes.get(folder);
    if (!files) {
      files = realIndexFiles(folder);
      this.indexes.set(folder, files);
    }
    return files;
  }

  /** esbuild parses this file with a module type or TypeScript settings. */
  async parseSettings(file: string): Promise<boolean> {
    const directory = path.dirname(file);
    if (/\.(js|jsx|ts|tsx)$/.test(file)) {
      const type = (await this.manifest(directory))?.type;
      if (type === "module" || type === "commonjs") return true;
    }
    return (
      !directory.split(path.sep).includes("node_modules") &&
      (await this.configuration(directory))
    );
  }

  /** The cached candidates actually read for this scope's parsing and side effects. */
  async metadata(start: string): Promise<MetadataFact[]> {
    const manifest = await this.manifest(start);
    const facts: MetadataFact[] = [];
    for (let directory = start; ;) {
      const regular = manifest?.directory === directory;
      facts.push({ file: path.join(directory, "package.json"), regular });
      const parent = path.dirname(directory);
      if (regular || parent === directory) break;
      directory = parent;
    }
    if (start.split(path.sep).includes("node_modules")) return facts;
    await this.configuration(start);
    const selected = this.configurationFiles.get(start);
    for (let directory = start; ;) {
      for (const name of ["tsconfig.json", "jsconfig.json"]) {
        const candidate = path.join(directory, name);
        const regular = candidate === selected;
        facts.push({ file: candidate, regular });
        if (regular) return facts;
      }
      const parent = path.dirname(directory);
      if (parent === directory) return facts;
      directory = parent;
    }
  }

  private manifest(directory: string): Promise<Manifest | undefined> {
    let manifest = this.manifests.get(directory);
    if (!manifest) {
      manifest = this.readManifest(directory);
      this.manifests.set(directory, manifest);
    }
    return manifest;
  }

  private async readManifest(directory: string): Promise<Manifest | undefined> {
    const file = path.join(directory, "package.json");
    if (await regularFile(file)) {
      const json = parsePackageJson(
        await fs.readFile(file, "utf8"),
        manifestFields,
        true,
      );
      // esbuild uses the first value of a repeated field.
      const field = (name: (typeof manifestFields)[number]): unknown =>
        json.values(name)[0];
      return {
        directory,
        type: field("type"),
        sideEffects: field("sideEffects"),
        main: field("main"),
        module: field("module"),
      };
    }
    const parent = path.dirname(directory);
    return parent === directory ? undefined : this.manifest(parent);
  }

  /** The nearest tsconfig.json, else jsconfig.json, sets parse options. */
  private configuration(directory: string): Promise<boolean> {
    let found = this.configurations.get(directory);
    if (!found) {
      found = (async () => {
        for (const name of ["tsconfig.json", "jsconfig.json"]) {
          const file = path.join(directory, name);
          if (await regularFile(file)) {
            this.configurationFiles.set(directory, file);
            return parseOptions(await fs.readFile(file, "utf8"));
          }
        }
        const parent = path.dirname(directory);
        const result =
          parent !== directory && (await this.configuration(parent));
        this.configurationFiles.set(
          directory,
          this.configurationFiles.get(parent),
        );
        return result;
      })();
      this.configurations.set(directory, found);
    }
    return found;
  }

  /** esbuild's `sideEffects` array: a bare pattern matches at any depth. */
  private patterns(manifest: Manifest): Array<(file: string) => boolean> {
    let matchers = this.matchers.get(manifest);
    if (!matchers) {
      const items = Array.isArray(manifest.sideEffects)
        ? manifest.sideEffects
        : [];
      matchers = items
        .filter((item): item is string => typeof item === "string")
        .map((item) => {
          const absolute = path
            .join(manifest.directory, item.includes("/") ? item : `**/${item}`)
            .replaceAll("\\", "/")
            .replace(/(.)\/$/, "$1");
          const glob = globExpression(absolute);
          return glob
            ? (file: string) => glob.test(file)
            : (file: string) => file === absolute;
        });
      this.matchers.set(manifest, matchers);
    }
    return matchers;
  }
}

/** The compiler options that esbuild reads for parsing, not for paths. */
const parseOptionNames = new Set([
  "jsx",
  "jsxFactory",
  "jsxFragmentFactory",
  "jsxImportSource",
  "experimentalDecorators",
  "useDefineForClassFields",
  "target",
  "strict",
  "alwaysStrict",
  "importsNotUsedAsValues",
  "preserveValueImports",
  "verbatimModuleSyntax",
]);

/**
 * A configuration that Mokly cannot read, or that extends another, may set
 * parse options, so it counts as setting them.
 */
function parseOptions(text: string): boolean {
  let json: Record<string, unknown>;
  try {
    json = parseEsbuildConfig(text);
  } catch {
    return true;
  }
  if (json.extends !== undefined) return true;
  const options = json.compilerOptions;
  return (
    jsonObject(options) &&
    Object.keys(options).some((name) => parseOptionNames.has(name))
  );
}

/** esbuild's glob conversion, or undefined for a pattern without wildcards. */
function globExpression(glob: string): RegExp | undefined {
  let source = "^";
  let wildcard = false;
  for (let index = 0; index < glob.length; index++) {
    const character = glob[index]!;
    if ("\\^$.+|()[]{}".includes(character)) source += `\\${character}`;
    else if (character === "?") {
      source += ".";
      wildcard = true;
    } else if (character === "*") {
      const previous = glob[index - 1];
      let stars = 1;
      while (glob[index + 1] === "*") {
        stars++;
        index++;
      }
      const next = glob[index + 1];
      if (
        stars > 1 &&
        (previous === undefined || previous === "/") &&
        (next === undefined || next === "/")
      ) {
        source += "(?:[^/]*(?:/|$))*";
        index++;
      } else source += "[^/]*";
      wildcard = true;
    } else source += character;
  }
  return wildcard ? new RegExp(`${source}$`) : undefined;
}

/** The real path of each index file of a folder. A link that reaches nothing has none. */
async function realIndexFiles(folder: string): Promise<ReadonlySet<string>> {
  const names = (await fs.readdir(folder)).filter((name) =>
    name.toLowerCase().startsWith("index."),
  );
  const files = await Promise.allSettled(
    names.map((name) => fs.realpath(path.join(folder, name))),
  );
  return new Set(
    files.flatMap((file) => (file.status === "fulfilled" ? file.value : [])),
  );
}

async function regularFile(file: string): Promise<boolean> {
  try {
    return (await fs.stat(file)).isFile();
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      ["ENOENT", "ENOTDIR"].includes(String(error.code))
    )
      return false;
    throw error;
  }
}
