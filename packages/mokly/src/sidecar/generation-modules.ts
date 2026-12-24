import nodeModule, { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { CompiledGeneration } from "../generated/sidecar/CompiledGeneration.js";

import {
  esModule,
  generationUrl,
  installGenerationHooks,
} from "./generation-module-hooks.js";
import { moduleRootsSync } from "./module-roots.js";
import type { ModuleRoots } from "./module-roots.js";
import { inside, repositoryOwned } from "./path-scope.js";

/** Node's loader calls `_compile` with the module format that it selected. */
interface CompiledModule extends NodeJS.Module {
  _compile(contents: string, file: string, format?: string): unknown;
  load(file: string): void;
}

const Module = nodeModule as unknown as new (
  file: string,
  parent?: NodeJS.Module,
) => CompiledModule;

let created = 0;

/**
 * The repository modules that one generation loads at run time. Node's shared
 * module cache keeps the first version of a file for the whole process, so each
 * generation evaluates its own copy of the current file. Every other file keeps
 * the shared cache.
 */
export class GenerationModules {
  readonly token = String(++created);
  private readonly modules = new Map<string, CompiledModule>();

  constructor(
    private readonly native: NodeJS.Require,
    readonly owns: (file: string) => boolean,
  ) {}

  load(file: string, parent?: NodeJS.Module): unknown {
    if (!path.isAbsolute(file) || !this.owns(file)) return this.native(file);
    const loaded = this.modules.get(file);
    if (loaded) return loaded.exports;

    const module = new Module(file, parent);
    const local = createRequire(file);
    module.require = ((name: string) =>
      this.load(local.resolve(name), module)) as NodeJS.Require;
    const compile = module._compile.bind(module);
    module._compile = (contents, name, format) => {
      if (esModule(contents, format)) this.loadEsModule(file, module);
      else compile(contents, name, format);
    };
    this.modules.set(file, module);
    try {
      module.load(file);
    } catch (error) {
      this.modules.delete(file);
      throw error;
    }
    return module.exports;
  }

  /** Follow the interop rules of Node's `require` of an ES module. */
  private loadEsModule(file: string, module: CompiledModule): void {
    if (!installGenerationHooks(this)) {
      module.exports = this.native(file);
      return;
    }
    const source = JSON.stringify(
      generationUrl(this.token, pathToFileURL(file)),
    );
    const evaluate = (name: string, contents: string): unknown => {
      const wrapper = new Module(
        path.join(
          path.dirname(file),
          `.mokly-${this.token}-${name}-${path.basename(file)}.mjs`,
        ),
        module,
      );
      wrapper._compile(contents, wrapper.id, "module");
      return wrapper.exports;
    };
    const { namespace } = evaluate(
      "namespace",
      `export * as namespace from ${source};`,
    ) as { namespace: Record<string, unknown> };
    if ("module.exports" in namespace)
      module.exports = namespace["module.exports"];
    else if (!("default" in namespace) || "__esModule" in namespace)
      module.exports = namespace;
    else
      module.exports = evaluate(
        "default",
        `export * from ${source};
         export { default } from ${source};
         export const __esModule = true;`,
      );
  }
}

/**
 * Select the repository files outside `node_modules` that a generation loads
 * for itself. The files of Mokly stay shared with the sidecar. The resolved
 * peers, such as React, stay shared with the installed packages that load them.
 * Node cannot load one native addon again after an edit.
 */
export function repositoryModules(
  params: BundleParams,
  peers: CompiledGeneration["peers"],
): (file: string) => boolean {
  const shared = new Set(Object.values(peers));
  const ownPackage = path.resolve(import.meta.dirname, "../..");
  let roots: ModuleRoots | undefined;
  return (file) => {
    if (
      shared.has(file) ||
      path.extname(file) === ".node" ||
      inside(ownPackage, file)
    )
      return false;
    const { source, repositories, dependencies } = (roots ??=
      moduleRootsSync(params));
    return [source, ...repositories].some((root) =>
      repositoryOwned(root, dependencies, file),
    );
  };
}
