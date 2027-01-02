import nodeModule from "node:module";
import type { ResolveFnOutput } from "node:module";
import { pathToFileURL } from "node:url";

import { bareSpecifier } from "./specifier.js";
import { startRequire } from "./vite-late-loads.js";
import {
  loaderName,
  loaderQuery,
  nameQuery,
  nodeFile,
  requireLoaderName,
} from "./vite-node-files.js";
import { requireWithReact } from "./vite-setup-react.js";

/** The requests of packages that Node cannot load without `tsx`. */
const compiled = new Set<string>();
/** The request that `tsx` compiles now, and whether `tsx` finds no file for it. */
let asked: { key: string; missing?: boolean } | undefined;

const requestKey = (importer: string, specifier: string) =>
  `${importer}\0${specifier}`;

/**
 * Let `tsx` compile a package that Node cannot load, when a file that `tsx` loads requires
 * it while `active`.
 *
 * `tsx` compiles a required file only when its name has the query of its importer. Other code
 * shares each package that Node loads without the query. So Node tries first.
 */
export function compilePackages(active: () => boolean): void {
  const native = nodeModule.prototype.require;
  nodeModule.prototype.require = function (this: NodeJS.Module, id: string) {
    const { filename } = this;
    const name = loaderName(id);
    const load = () => {
      const end = startRequire(this, id);
      try {
        return requireWithReact(this, id, () =>
          requireLoaderName(
            name,
            () => Reflect.apply(native, this, [id]) as unknown,
          ),
        );
      } finally {
        end();
      }
    };
    if (!active() || !nameQuery(filename ?? "") || !bareSpecifier(id))
      return load();
    const key = requestKey(filename, id);
    let failure: unknown;
    if (!compiled.has(key))
      try {
        return load();
      } catch (error) {
        if (!loadFailure(error)) throw error;
        failure = error;
      }
    const outer = asked;
    const request: typeof asked = { key };
    asked = request;
    compiled.add(key);
    try {
      return load();
    } catch (error) {
      compiled.delete(key);
      throw request.missing && failure ? failure : error;
    } finally {
      asked = outer;
    }
  };
}

/** Whether Node could not load a package, or ran it in another way than a compiler expects. */
function loadFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = "code" in error ? String(error.code) : "";
  // `tsx` cannot require a module that awaits at its top level either.
  if (code === "ERR_REQUIRE_ASYNC_MODULE") return false;
  return (
    /^(ERR_|MODULE_NOT_FOUND$)/.test(code) ||
    [SyntaxError, ReferenceError, TypeError].some(
      (type) => error instanceof type,
    )
  );
}

/**
 * Select the package that `parentURL` imports. `select` looks it up from the importer with
 * the given query in its name. Only a request that `tsx` compiles keeps the query, because
 * another caller, such as the one of `require.resolve`, can read the file.
 */
export function selectPackage(
  specifier: string,
  parentURL: string | undefined,
  select: (query: string) => ResolveFnOutput,
): ResolveFnOutput {
  const importer = bareSpecifier(specifier) ? nodeFile(parentURL) : undefined;
  const query = loaderQuery(parentURL) || moduleQuery(parentURL);
  if (importer === undefined || !query) return select("");
  if (asked?.key === requestKey(importer + query, specifier))
    try {
      return select(query);
    } catch (error) {
      asked.missing = true;
      throw error;
    }
  try {
    return select("");
  } catch (error) {
    try {
      return withoutQuery(select(query));
    } catch {
      throw error;
    }
  }
}

export function withoutQuery(result: ResolveFnOutput): ResolveFnOutput {
  const file = nodeFile(result.url);
  return file ? { ...result, url: pathToFileURL(file).href } : result;
}

/** The query of the files that `tsx` requires for a module that `tsImport` loads. */
function moduleQuery(parentURL: string | undefined): string {
  const namespace = /[?&]tsx-namespace=([^&#]*)/.exec(parentURL ?? "")?.[1];
  return namespace ? `?namespace=${namespace}` : "";
}
