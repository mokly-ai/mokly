import nodeModule, { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

import { detail } from "./errors.js";
import { importPath } from "./importer-resolution.js";
import { resolveRecorded } from "./missing-imports.js";
import { ModulePaths } from "./module-paths.js";
import type { ModuleSources } from "./module-paths.js";
import { commonJsNames, importedNames } from "./postcss-common-js.js";
import { moduleBytes } from "./postcss-evidence.js";
import { importAddress } from "./postcss-import-address.js";
import { localModule } from "./postcss-local-imports.js";
import { ownLookups } from "./postcss-own-lookups.js";
import { moklyCopy, otherSide, samePackage } from "./postcss-package-copy.js";
import { ownJsonRequire, postcssNativeImport } from "./postcss-path-hooks.js";
import { postcssRequireTarget } from "./postcss-require-target.js";
import { resolutionOptions } from "./resolution.js";
import { bareSpecifier } from "./specifier.js";
import { mappedSide } from "./vite-node-files.js";

let sources: ModulePaths;
const dynamicFiles = new Set<string>();
const commonJs = new Map<string, { exports: unknown }>();
const requiredFiles = new Map<
  string,
  { named: Set<string>; byPackage: boolean }
>();

export async function configureResolution(
  params: ModuleSources,
): Promise<ModulePaths> {
  sources = await ModulePaths.create(params);
  if (mappedSide(sources) && typeof nodeModule.registerHooks === "function")
    (await import("./postcss-base-loads.js")).mapBaseLoads(sources);
  return sources;
}

/** Record-form and dynamic imports use the side's import conditions and mapping. */
export async function resolvePlugin(
  name: string,
  file: string,
): Promise<string> {
  let resolvedPath: string | undefined;
  await build({
    absWorkingDir: path.dirname(file),
    stdin: {
      contents: `import ${JSON.stringify(name)};`,
      resolveDir: path.dirname(file),
    },
    bundle: true,
    write: false,
    platform: "node",
    mainFields: ["main"],
    ...resolutionOptions(sources.sourceRoot, sources.settings),
    conditions: ["node", "node-addons", ...(sources.settings.conditions ?? [])],
    logLevel: "silent",
    plugins: [
      {
        name: "postcss-record",
        setup(builder) {
          builder.onResolve({ filter: /.*/ }, async (args) => {
            if (args.pluginData === "resolved") return;
            const resolved = await resolveRecorded(
              sources,
              builder,
              args.path,
              {
                resolveDir: args.resolveDir,
                kind: "import-statement",
                pluginData: "resolved",
              },
            );
            if (resolved.errors.length) return { errors: resolved.errors };
            try {
              resolvedPath = await importPath(sources, name, resolved);
              await sources.dependencyUsage.resolved(
                name,
                path.dirname(file),
                resolvedPath,
              );
              return { path: resolvedPath, external: true };
            } catch (error) {
              return { errors: [{ text: detail(error) }] };
            }
          });
        },
      },
    ],
  });
  if (!resolvedPath)
    throw new Error(`could not resolve PostCSS plugin ${name}`);
  return resolvedPath;
}

export async function importPlugin(
  file: string,
  specifier: string,
): Promise<Record<string, unknown>> {
  if (path.isAbsolute(file) && sources.repositoryOwned(file)) {
    const { importPostcssModule } = await import("./postcss-module.js");
    const { module, modules, commonJs } = await importPostcssModule(
      file,
      sources,
      { kind: "import", specifier },
    );
    modules.forEach((file) => dynamicFiles.add(file));
    return commonJs ? importedNames(module) : module;
  }
  const url = path.isAbsolute(file) ? pathToFileURL(file).href : file;
  return postcssNativeImport(url, () => import(url));
}

function requireLocal(file: string): unknown {
  const cached = commonJs.get(file);
  if (cached) return cached.exports;
  if (path.extname(file) === ".json") {
    dynamicFiles.add(file);
    return ownJsonRequire(file, () => createRequire(file)(file));
  }
  const module = { exports: {} };
  commonJs.set(file, module);
  dynamicFiles.add(file);
  try {
    const { require, resolve } = context(file);
    localModule(
      moduleBytes(file).toString(),
      file,
      (...request) => importProject(file, ...request),
      resolve,
    )(module, module.exports, require, path.dirname(file), file);
    return module.exports;
  } catch (error) {
    commonJs.delete(file);
    throw error;
  }
}

/** An `import()` of a module that `requireLocal` runs, for a name that starts at this module. */
async function importProject(
  file: string,
  name: string,
  options: ImportCallOptions | undefined,
  absentPackage: () => Promise<unknown>,
): Promise<unknown> {
  // Node gives the error that a plugin can expect for a missing file.
  const absent = () =>
    /^\.\.?\//.test(name)
      ? import(new URL(name, pathToFileURL(file)).href, options)
      : absentPackage();
  let target;
  const copy = bareSpecifier(name)
    ? ownLookups.run(() => moklyCopy(name))
    : undefined;
  try {
    target = await resolvePlugin(name, file);
  } catch (error) {
    if (!copy || !otherSide(sources, copy)) return absent();
    ownLookups.run(() => importAddress(sources, name, file));
    throw error;
  }
  // One copy of a package stays one instance.
  if (copy && samePackage(copy, target)) return absent();
  if (path.isAbsolute(target)) dynamicFiles.add(target);
  if (Object.keys(options?.with ?? {}).length) {
    const url = pathToFileURL(target).href;
    return postcssNativeImport(url, () => import(url, options));
  }
  if (!path.isAbsolute(target) || !sources.repositoryOwned(target))
    return importPlugin(target, name);
  const { importPostcssModule, unbuilt } = await import("./postcss-module.js");
  let loaded;
  try {
    loaded = await importPostcssModule(target, sources, {
      kind: "import",
      specifier: name,
    });
  } catch (error) {
    if (!unbuilt.has(error as object)) throw error;
    return bareSpecifier(name)
      ? import(pathToFileURL(target).href, options)
      : absent();
  }
  loaded.modules.forEach((file) => dynamicFiles.add(file));
  return loaded.commonJs ? commonJsNames(loaded.module) : loaded.module;
}

/** Keep synchronous requires and asynchronous imports rooted at the mapped module. */
export function context(file: string) {
  const native = createRequire(file);
  const resolve = (name: string, options?: { paths?: string[] }) =>
    ownLookups.run(() => postcssRequireTarget(sources, name, file, options))
      .file;
  const require = Object.assign(
    (name: string) => {
      if (
        name ===
        fileURLToPath(new URL("./postcss-resolution.js", import.meta.url))
      )
        return { context };
      const { file: target, named } = ownLookups.run(() =>
        postcssRequireTarget(sources, name, file, undefined, true),
      );
      if (!path.isAbsolute(target) || !sources.repositoryOwned(target))
        return native(target);
      const loaded = requireLocal(target);
      let entry = requiredFiles.get(target);
      if (!entry)
        requiredFiles.set(
          target,
          (entry = { named: new Set(), byPackage: true }),
        );
      entry.named.add(named);
      entry.byPackage &&= bareSpecifier(name) && !path.isAbsolute(name);
      return loaded;
    },
    native,
    { resolve },
  );
  return {
    require,
    resolve: (name: unknown, parent?: unknown) =>
      ownLookups.run(() => importAddress(sources, name, file, parent)),
    async import(value: unknown, options?: ImportCallOptions) {
      const name = String(value);
      const resolved = name.startsWith("file:")
        ? await sources.resolve(fileURLToPath(name))
        : /^(node|data):/.test(name)
          ? name
          : await resolvePlugin(name, file);
      if (path.isAbsolute(resolved)) dynamicFiles.add(resolved);
      if (options) {
        const url = path.isAbsolute(resolved)
          ? pathToFileURL(resolved).href
          : resolved;
        return postcssNativeImport(url, () => import(url, options));
      }
      return importPlugin(resolved, name);
    },
  };
}

export function loadedFiles(root: string): string[] {
  return [...dynamicFiles].filter((file) => repositoryModule(root, file));
}

/** The executed files omit resolution-only probes and ordinary file reads. */
export function nodeLoadedFiles(
  root: string,
  observed: Iterable<string>,
): Map<string, boolean> {
  const native = new Set(observed);
  const files = new Map(
    [...native]
      .filter((file) => repositoryModule(root, file))
      .map((file): [string, boolean] => [file, false]),
  );
  for (const [file, entry] of requiredFiles) {
    const byPackage = entry.byPackage && !native.has(file);
    for (const named of entry.named)
      if (repositoryModule(root, named))
        files.set(named, (files.get(named) ?? true) && byPackage);
  }
  return files;
}

const runtime = path.resolve(import.meta.dirname, "../..");

/** Whether a loaded file is a module of the repository, not of a package or of Mokly. */
export function repositoryModule(root: string, file: string): boolean {
  const relative = path.relative(root, file);
  return (
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative) &&
    !relative.split(path.sep).includes("node_modules") &&
    !file.startsWith(runtime + path.sep)
  );
}

export function plainObject(value: unknown): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === "object" &&
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null)
  );
}
