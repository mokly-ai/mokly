import fs from "node:fs";
import nodeModule from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compileFunction } from "node:vm";

interface ModuleTable {
  token: string;
  owns(file: string): boolean;
  load(file: string): unknown;
}

const paths = nodeModule as unknown as { _pathCache: Record<string, string> };
const query = "mokly-generation";
const loadKey = Symbol.for("mokly.generationModule");
/** Node keeps ES modules for the life of the process, and each can import later. */
const tables = new Map<string, ModuleTable>();
let installed = false;

/** Give Node's ES module cache one entry of a file for each generation. */
export function generationUrl(token: string, url: URL): string {
  const versioned = new URL(url);
  versioned.searchParams.set(query, token);
  return versioned.href;
}

function generation(url: string | undefined): ModuleTable | undefined {
  if (!url?.startsWith("file:")) return;
  const token = new URL(url).searchParams.get(query);
  return token === null ? undefined : tables.get(token);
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
export function installGenerationHooks(table: ModuleTable): boolean {
  if (typeof nodeModule.registerHooks !== "function") return false;
  tables.set(table.token, table);
  if (installed) return true;
  installed = true;
  Object.defineProperty(globalThis, loadKey, {
    value: (token: string, file: string) => tables.get(token)!.load(file),
  });
  nodeModule.registerHooks({
    resolve(specifier, context, nextResolve) {
      const result = nextResolve(specifier, context);
      const table = generation(context.parentURL);
      if (!table || !result.url.startsWith("file:")) return result;
      const url = new URL(result.url);
      const file = fileURLToPath(url);
      if (!table.owns(file)) return result;
      return result.format === "json" ||
        esModule(fs.readFileSync(file, "utf8"), result.format)
        ? { ...result, url: generationUrl(table.token, url) }
        : { ...result, format: "commonjs", url: commonJsUrl(table, file) };
    },
  });
  return true;
}

/**
 * Give an imported CommonJS file a wrapper path of its generation, because
 * Node's shared cache holds CommonJS modules by path without the query. The
 * wrapper returns the copy of the module table. Node reads the export names
 * from the source after the return. The hook serves one load, which follows the
 * resolution at once.
 */
function commonJsUrl(table: ModuleTable, file: string): string {
  const wrapper = path.join(
    path.dirname(file),
    `.mokly-${table.token}-commonjs-${path.basename(file)}.cjs`,
  );
  const wrapperUrl = pathToFileURL(wrapper).href;
  if (paths._pathCache[`${wrapper}\0`]) return wrapperUrl;
  // Node resolves the path again before it evaluates the wrapper.
  paths._pathCache[`${wrapper}\0`] = wrapper;
  const contents = fs.readFileSync(file, "utf8");
  const code = /\.c?ts$/.test(file) ? javascript(contents) : contents;
  const load = `globalThis[Symbol.for(${JSON.stringify(loadKey.description)})]`;
  const hooks = nodeModule.registerHooks({
    load(url, context, nextLoad) {
      if (url !== wrapperUrl) return nextLoad(url, context);
      hooks.deregister();
      return {
        format: "commonjs",
        source: `module.exports = ${load}(${JSON.stringify(table.token)}, ${JSON.stringify(file)}); return;\n${withoutHashbang(code)}`,
        shortCircuit: true,
      };
    },
  });
  return wrapperUrl;
}

function javascript(typescript: string): string {
  return nodeModule.stripTypeScriptTypes(typescript);
}

function withoutHashbang(code: string): string {
  return code.replace(/^#!.*/, "");
}
