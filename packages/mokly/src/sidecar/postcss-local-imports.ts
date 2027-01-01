import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";

const traverse = traverseModule.default;
const parameters = ["module", "exports", "require", "__dirname", "__filename"];
const mokly = fileURLToPath(import.meta.url);

/** Load a file or a package of the project. `missing` is the error of Node for the same request. */
type ProjectImport = (
  name: string,
  options: ImportCallOptions | undefined,
  missing: unknown,
) => Promise<unknown>;

/**
 * The function of a CommonJS module that runs without a bundle. Node starts each `import()` of such
 * a module at Mokly, so `project` loads what Node cannot find from there.
 */
export function localModule(source: string, project: ProjectImport) {
  const { code, binding } = importCalls(source);
  if (!binding) return new Function(...parameters, code);
  return new Function(
    binding,
    `return function anonymous(${parameters.join()}) {${code}\n}`,
  )((value: unknown, options?: ImportCallOptions) =>
    localImport(value, options, project),
  ) as (...values: unknown[]) => void;
}

async function localImport(
  value: unknown,
  options: ImportCallOptions | undefined,
  project: ProjectImport,
): Promise<unknown> {
  const name = `${value as string}`;
  let missing: unknown;
  // A relative path of the project can have the name of a file of Mokly.
  if (!/^\.\.?\//.test(name) || !existsSync(new URL(name, import.meta.url)))
    try {
      return (await import(name, options)) as unknown;
    } catch (error) {
      if (!String(error).includes(`imported from ${mokly}`)) throw error;
      missing = error;
    }
  return project(name, options, missing);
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
