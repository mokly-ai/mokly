import fs from "node:fs";
import nodeModule from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compileFunction } from "node:vm";

export interface ModuleTable {
  token: string;
  /** The wrapper of each CommonJS file that an ES module imports. */
  wrappers: Map<string, string>;
  owns(file: string): boolean;
  load(file: string): unknown;
}

type ModuleCache = NodeJS.Dict<NodeJS.Module>;

/** Node's loader calls `_compile` with the module format that it selected. */
export interface CompiledModule extends NodeJS.Module {
  _compile(contents: string, file: string, format?: string): unknown;
  load(file: string): void;
}

export const Module = nodeModule as unknown as {
  new (file: string, parent?: NodeJS.Module): CompiledModule;
  _cache: ModuleCache;
  _resolveFilename(name: string, parent: NodeJS.Module): string;
};
const loadKey = Symbol.for("mokly.generationModule");
/**
 * Node keeps ES modules for the life of the process, and each can import later.
 * Their generation still owns its table, so a released table can go.
 */
const tables = new Map<string, WeakRef<ModuleTable>>();
/** The table of each ES module URL that a generation loads. */
const urls = new Map<string, string>();
let installed = false;

/** Node reads the CommonJS cache from this property for each synchronous load. */
export function withModuleCache<T>(cache: ModuleCache, run: () => T): T {
  const previous = Module._cache;
  Module._cache = cache;
  try {
    return run();
  } finally {
    Module._cache = previous;
  }
}

/** Keep the loads of a shared module in the shared cache while it evaluates. */
export function loadShared(module: CompiledModule, shared: ModuleCache): void {
  const load = module.load.bind(module);
  module.load = (file) => withModuleCache(shared, () => load(file));
}

/** Evaluate an ES module text beside `file`, and return its namespace. */
export function evaluateBeside(
  file: string,
  name: string,
  contents: string,
): Record<string, unknown> {
  const module = new Module(
    path.join(path.dirname(file), `.mokly-${name}-${path.basename(file)}.mjs`),
  );
  module._compile(contents, module.id, "module");
  return module.exports as Record<string, unknown>;
}

/**
 * Give Node's ES module cache one entry of a URL for each generation. The
 * authored text of the URL stays, because Node tells modules apart by it.
 */
export function generationUrl(table: ModuleTable, url: string): string {
  if (urls.has(url)) return url;
  const end = url.includes("#") ? url.indexOf("#") : url.length;
  const address = url.slice(0, end);
  const separator = address.includes("?") ? "&" : "?";
  const marked = `${address}${separator}mokly-generation=${table.token}${url.slice(end)}`;
  urls.set(marked, table.token);
  return marked;
}

/** Read the format that Node leaves open when a package has no `type`. */
export function esModule(contents: string, format?: string | null): boolean {
  if (format?.startsWith("module")) return true;
  if (format?.startsWith("commonjs")) return false;
  const code = format === "typescript" ? javascript(contents) : contents;
  try {
    compileFunction(withoutHashbang(code), [
      "exports",
      "require",
      "module",
      "__filename",
      "__dirname",
    ]);
    return false;
  } catch {
    return true;
  }
}

/**
 * Keep the imports of a generation's ES modules in that generation. This hook
 * stays for the life of the process. A lasting `load` hook would break some
 * CommonJS imports on Node 22.
 */
export function installGenerationHooks(table: ModuleTable): void {
  if (!tables.has(table.token)) tables.set(table.token, new WeakRef(table));
  if (installed) return;
  installed = true;
  Object.defineProperty(globalThis, loadKey, { value: loadImported });
  nodeModule.registerHooks({
    resolve(specifier, context, nextResolve) {
      const result = nextResolve(specifier, context);
      const token = urls.get(context.parentURL ?? "");
      const table = token && tables.get(token)?.deref();
      if (
        !table ||
        !result.url.startsWith("file:") ||
        context.conditions.includes("require")
      )
        return result;
      const file = fileURLToPath(result.url);
      if (!table.owns(file)) return result;
      return result.format === "json" ||
        esModule(fs.readFileSync(file, "utf8"), result.format)
        ? { ...result, url: generationUrl(table, result.url) }
        : { ...result, format: "module", url: commonJsUrl(table, file) };
    },
  });
}

/**
 * Give an imported CommonJS file a wrapper of its generation, because Node's
 * ES module loader keeps CommonJS modules by path without the query. The
 * wrapper has the exports that Node gives to an import of the file.
 */
function commonJsUrl(table: ModuleTable, file: string): string {
  let url = table.wrappers.get(file);
  if (url) return url;
  const names = exportNames(table.token, file);
  const load = `globalThis[Symbol.for(${JSON.stringify(loadKey.description)})]`;
  const source = `var { exports, values } = ${load}(${[table.token, file, names].map((value) => JSON.stringify(value)).join()});
    export { exports as default };
    ${names.map((name, index) => `var value${index} = values[${index}]; export { value${index} as ${JSON.stringify(name)} };`).join("\n")}`;
  url = `data:text/javascript,${encodeURIComponent(source)}`;
  table.wrappers.set(file, url);
  return url;
}

function loadImported(token: string, file: string, names: string[]) {
  const table = tables.get(token)?.deref();
  const exports = table
    ? table.load(file)
    : (nodeModule.createRequire(file)(file) as unknown);
  const value = (name: string): unknown => {
    if (name === "module.exports") return exports;
    if (exports == null || !Object.hasOwn(exports, name)) return;
    try {
      return (exports as Record<string, unknown>)[name];
    } catch {
      return;
    }
  };
  return { exports, values: names.map(value) };
}

/**
 * Let Node find the export names of a CommonJS file. Node reads them from the
 * text, so a `return` before the authored code keeps it from running. The empty
 * module cache makes Node read the current files that the code exports again.
 */
function exportNames(token: string, file: string): string[] {
  const contents = fs.readFileSync(file, "utf8");
  const code = /\.c?ts$/.test(file) ? javascript(contents) : contents;
  const probe = path.join(
    path.dirname(file),
    `.mokly-${token}-names-${path.basename(file)}.cjs`,
  );
  const url = pathToFileURL(probe).href;
  const hooks = nodeModule.registerHooks({
    resolve: (specifier, context, nextResolve) =>
      specifier === url || specifier === probe
        ? { url, format: "commonjs", shortCircuit: true }
        : nextResolve(specifier, context),
    load: (requested, context, nextLoad) =>
      requested === url
        ? {
            format: "commonjs",
            source: `return;\n${withoutHashbang(code)}`,
            shortCircuit: true,
          }
        : nextLoad(requested, context),
  });
  try {
    const { namespace } = withModuleCache({}, () =>
      evaluateBeside(
        file,
        `${token}-names`,
        `export * as namespace from ${JSON.stringify(url)};`,
      ),
    );
    return Object.keys(namespace as object).filter(
      (name) => name !== "default",
    );
  } finally {
    hooks.deregister();
  }
}

function javascript(typescript: string): string {
  return nodeModule.stripTypeScriptTypes(typescript);
}

function withoutHashbang(code: string): string {
  return code.replace(/^#!.*/, "");
}
