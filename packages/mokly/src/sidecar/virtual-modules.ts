import fs from "node:fs/promises";
import path from "node:path";

import { cssModulePrefix } from "./css-modules.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";

export const authoringExports =
  "defineScreen,defineComponent,definePage,defineUseCase,defineFolder,MockLink,mockLink,ReviewIgnore,ReviewIgnoreScope,reviewMaterialKey";

/** Build the facade key from a repository-owned importer outside this package. */
export async function authoringModulePath(
  root: string,
  importerPath: string,
  paths: ModulePaths,
): Promise<string | null> {
  const ownPackage = path.resolve(import.meta.dirname, "../..");
  const importer =
    importerPath && (await fs.realpath(importerPath).catch(() => importerPath));
  const attributed =
    importer &&
    paths.repositoryOwned(importer) &&
    !inside(ownPackage, importer);
  return attributed ? logical(root, importer) : null;
}

/** Build the authoring facade with a caller-selected runtime expression. */
export function authoringModuleSource(
  argumentsText: string,
  runtimeExpression = 'require("mokly:runtime")',
): string {
  return `const api = ${runtimeExpression}.authoring(${argumentsText === "null" ? "undefined" : argumentsText});
        export const {${authoringExports}} = api;`;
}

/** Allow reserved runtime imports only from their owning virtual modules. */
export function runtimeImportAllowed(
  specifier: string,
  namespace: string,
): boolean {
  return specifier.startsWith(cssModulePrefix)
    ? namespace === "mokly-css"
    : specifier === "mokly:runtime" &&
        [
          "mokly-authoring",
          "mokly-css",
          "mokly-style",
          "mokly-jsx",
          "mokly-jsx-source",
        ].includes(namespace);
}

/** Build the CSS Modules stub with caller-selected runtime and class imports. */
export function cssModuleSource(
  file: string,
  runtimeExpression = 'require("mokly:runtime")',
  classesModule = cssModulePrefix + file,
): string {
  return `export default ${runtimeExpression}.css(${JSON.stringify(file)});\nexport * from ${JSON.stringify(classesModule)};`;
}
