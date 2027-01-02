import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { isBuiltin } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";
import { transformSync } from "esbuild";

import { postcssScriptLoaders } from "./postcss-source.js";
import { namedPackage } from "./specifier.js";

const traverse = traverseModule.default;
const parameters = ["module", "exports", "require", "__dirname", "__filename"];
const mokly = fileURLToPath(import.meta.url);

/** Load a file or a package of the project. `absent` answers for what the project does not have. */
type ProjectImport = (
  name: string,
  options: ImportCallOptions | undefined,
  absent: () => Promise<unknown>,
) => Promise<unknown>;

/**
 * The function of a CommonJS module that runs without a bundle. Node starts each `import()` of such
 * a module at Mokly, so `project` loads its own packages and what Node cannot find from there.
 * `resolve` takes the place of `import.meta.resolve`.
 */
export function localModule(
  source: string,
  file: string,
  project: ProjectImport,
  resolve: (name: unknown, parent?: unknown) => string,
) {
  // A source cannot hold a name that has its own digest.
  const digest = createHash("sha256").update(source).digest("hex");
  const address = `moklyResolve_${digest}`;
  const compiled = transformSync(source, {
    loader: postcssScriptLoaders[path.extname(file)] ?? "js",
    format: "cjs",
    sourcefile: file,
    define: {
      "import.meta.url": JSON.stringify(pathToFileURL(file).href),
      "import.meta.dirname": JSON.stringify(path.dirname(file)),
      "import.meta.filename": JSON.stringify(file),
      "import.meta.resolve": address,
    },
  }).code;
  const { code, binding } = importCalls(compiled);
  const names = new Map<string, unknown>();
  if (code.includes(address)) names.set(address, resolve);
  if (binding)
    names.set(binding, (value: unknown, options?: ImportCallOptions) =>
      localImport(value, options, project),
    );
  if (!names.size) return new Function(...parameters, code);
  return new Function(
    ...names.keys(),
    `return function anonymous(${parameters.join()}) {${code}\n}`,
  )(...names.values()) as (...values: unknown[]) => void;
}

async function localImport(
  value: unknown,
  options: ImportCallOptions | undefined,
  project: ProjectImport,
): Promise<unknown> {
  const name = `${value as string}`;
  const native = () => import(name, options) as Promise<unknown>;
  if (projectPackage(name) && validOptions(options))
    return project(name, options, native);
  let missing: unknown;
  // A relative path of the project can have the name of a file of Mokly.
  if (!/^\.\.?\//.test(name) || !existsSync(new URL(name, import.meta.url)))
    try {
      return await native();
    } catch (error) {
      if (!String(error).includes(`imported from ${mokly}`)) throw error;
      missing = error;
    }
  return project(name, options, () => Promise.reject(missing as Error));
}

/** A package that the project can have itself. `postcss` is the copy that processes the stylesheet. */
function projectPackage(name: string): boolean {
  const request = namedPackage(name);
  return request !== undefined && request !== "postcss" && !isBuiltin(name);
}

/** Node refuses each other second argument of an `import()` before it loads a file. */
function validOptions(options: ImportCallOptions | undefined): boolean {
  return [options, options?.with].every(
    (value) => value === undefined || Object(value) === value,
  );
}

/** Give each `import()` to the function `binding`. Source that the parser refuses stays as it is. */
function importCalls(source: string): { code: string; binding?: string } {
  if (!/\bimport\b/.test(source)) return { code: source };
  let ast;
  try {
    ast = parse(source, {
      sourceType: "script",
      createImportExpressions: true,
      allowReturnOutsideFunction: true,
      plugins: ["explicitResourceManagement"],
    });
  } catch {
    return { code: source };
  }
  const starts: number[] = [];
  let binding = "";
  traverse(ast, {
    Program(program) {
      binding = program.scope.generateUidIdentifier("moklyImport").name;
    },
    ImportExpression({ node }) {
      starts.push(node.start!);
    },
  });
  if (!starts.length) return { code: source };
  let code = source;
  for (const start of starts.sort((a, b) => b - a))
    code = code.slice(0, start) + binding + code.slice(start + "import".length);
  return { code, binding };
}
