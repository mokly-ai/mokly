import fs from "node:fs";
import nodeModule from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compileFunction } from "node:vm";

interface ModuleTable {
  token: string;
  /** The wrapper URLs that Node loads or that its ES module cache holds. */
  wrappers: Set<string>;
  owns(file: string): boolean;
  load(file: string): unknown;
}

const paths = nodeModule as unknown as { _pathCache: Record<string, string> };
const marker = /[?&]mokly-generation=(\d+)(?=#|$)/;
const wrapperName = /(?<=^file:.*\/)\.mokly-\d+-commonjs-([^/]+)\.cjs$/;
const loadKey = "mokly.generationModule";
/**
 * Node keeps ES modules for the life of the process, and each can import later.
 * Their generation still owns its table, so a released table can go.
 */
const tables = new Map<string, WeakRef<ModuleTable>>();
let installed = false;

/**
 * Give Node's ES module cache one entry of a URL for each generation. The
 * authored text of the URL stays, because Node tells modules apart by it.
 */
export function generationUrl(token: string, url: string): string {
  if (marker.test(url)) return url;
  const end = url.includes("#") ? url.indexOf("#") : url.length;
  const address = url.slice(0, end);
  const separator = address.includes("?") ? "&" : "?";
  return `${address}${separator}mokly-generation=${token}${url.slice(end)}`;
}

function generation(url: string | undefined): ModuleTable | undefined {
  const token = url?.startsWith("file:") && marker.exec(url)?.[1];
  return token ? tables.get(token)?.deref() : undefined;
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
  Object.defineProperty(nodeModule, loadKey, { value: loadWrapped });
  nodeModule.registerHooks({
    resolve(specifier, context, nextResolve) {
      // `import.meta.resolve` gives authored code the URL of a wrapper. Node
      // itself resolves the plain path of a wrapper before it evaluates it.
      const authored = specifier.replace(wrapperName, "$1");
      const result = nextResolve(authored, context);
      const table = generation(context.parentURL);
      if (!table || !result.url.startsWith("file:")) return result;
      const file = fileURLToPath(result.url);
      if (!table.owns(file)) return result;
      return result.format === "json" ||
        esModule(fs.readFileSync(file, "utf8"), result.format)
        ? { ...result, url: generationUrl(table.token, result.url) }
        : { ...result, format: "commonjs", url: commonJsUrl(table, file) };
    },
  });
}

/**
 * Give an imported CommonJS file a wrapper path of its generation, because
 * Node's shared cache holds CommonJS modules by path without the query. The
 * hook serves the one load that follows the resolution. It ends without a load
 * when `import.meta.resolve` asked for the URL.
 */
function commonJsUrl(table: ModuleTable, file: string): string {
  const wrapper = path.join(
    path.dirname(file),
    `.mokly-${table.token}-commonjs-${path.basename(file)}.cjs`,
  );
  const wrapperUrl = pathToFileURL(wrapper).href;
  if (table.wrappers.has(wrapperUrl)) return wrapperUrl;
  table.wrappers.add(wrapperUrl);
  // Node resolves the path again before it evaluates the wrapper.
  paths._pathCache[`${wrapper}\0`] = wrapper;
  const hooks = nodeModule.registerHooks({
    load(url, context, nextLoad) {
      if (url !== wrapperUrl) return nextLoad(url, context);
      clearImmediate(unused);
      hooks.deregister();
      dropParsedModules(table);
      return {
        format: "commonjs",
        source: wrapperSource(table.token, file),
        shortCircuit: true,
      };
    },
  });
  const unused = setImmediate(() => {
    hooks.deregister();
    table.wrappers.delete(wrapperUrl);
  });
  return wrapperUrl;
}

/**
 * Return the copy of the module table. Node reads the export names from the
 * authored source after the return, where its re-exports must stay at the top
 * level. The authored declarations share the scope of the return, so it names
 * only `arguments`: the CommonJS `module` is at index 2.
 */
function wrapperSource(token: string, file: string): string {
  const contents = fs.readFileSync(file, "utf8");
  const code = /\.c?ts$/.test(file) ? javascript(contents) : contents;
  const load = `arguments[2].constructor[${JSON.stringify(loadKey)}]`;
  return `arguments[2].exports = ${load}(${JSON.stringify(token)}, ${JSON.stringify(file)}); return;
${withoutHashbang(code)}`;
}

function loadWrapped(token: string, file: string): unknown {
  const table = tables.get(token)?.deref();
  if (!table) return nodeModule.createRequire(file)(file);
  dropParsedModules(table);
  return table.load(file);
}

/**
 * To find re-exported names, Node puts an entry of each re-exported file in the
 * shared CommonJS cache and does not load it. The entry would keep the names of
 * that version for the later generations.
 */
function dropParsedModules(table: ModuleTable): void {
  const { cache } = nodeModule.createRequire(import.meta.url);
  for (const [file, module] of Object.entries(cache))
    if (
      module &&
      !module.loaded &&
      !module.parent &&
      !path.basename(file).startsWith(".mokly-") &&
      table.owns(file)
    )
      delete cache[file];
}

function javascript(typescript: string): string {
  return nodeModule.stripTypeScriptTypes(typescript);
}

function withoutHashbang(code: string): string {
  return code.replace(/^#!.*/, "");
}
