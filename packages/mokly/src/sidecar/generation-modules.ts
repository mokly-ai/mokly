import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { CompiledGeneration } from "../generated/sidecar/CompiledGeneration.js";

import {
  esModule,
  evaluateBeside,
  generationUrl,
  installGenerationHooks,
  loadShared,
  Module,
  withModuleCache,
} from "./generation-module-hooks.js";
import type { CompiledModule, ModuleTable } from "./generation-module-hooks.js";
import { moduleRootsSync } from "./module-roots.js";
import type { ModuleRoots } from "./module-roots.js";
import { inside, repositoryOwned } from "./path-scope.js";

let created = 0;

/**
 * The repository modules that one generation loads at run time. Node's shared
 * module cache keeps the first version of a file for the whole process, so each
 * generation evaluates its own copy of the current file. Every other file keeps
 * the shared cache.
 */
export class GenerationModules implements ModuleTable {
  readonly token = String(++created);
  readonly wrappers = new Map<string, string>();
  private readonly modules: NodeJS.Dict<NodeJS.Module> = {};
  private readonly shared: NodeJS.Dict<NodeJS.Module>;
  private readonly cache: NodeJS.Dict<NodeJS.Module>;

  constructor(
    private readonly native: NodeJS.Require,
    readonly owns: (file: string) => boolean,
  ) {
    this.shared = native.cache;
    this.cache = this.cacheView();
  }

  /**
   * A shared module keeps the module that loaded it first. So `native` loads
   * only the shared modules, and a released generation stays free.
   */
  load(file: string, load?: NodeJS.Require): unknown {
    if (!path.isAbsolute(file) || !this.owns(file))
      return withModuleCache(this.shared, () => this.native(file) as unknown);
    const local = load ?? createRequire(file);
    return withModuleCache(this.cache, () => local(file) as unknown);
  }

  /** The `require.cache` of this generation, which Node's own loader fills. */
  private cacheView(): NodeJS.Dict<NodeJS.Module> {
    const select = (file: string | symbol) =>
      typeof file === "string" && path.isAbsolute(file) && this.owns(file)
        ? this.modules
        : this.shared;
    return new Proxy<NodeJS.Dict<NodeJS.Module>>(
      {},
      {
        get: (_, file) => Reflect.get(select(file), file) as unknown,
        has: (_, file) => Reflect.has(select(file), file),
        set: (_, file, module: NodeJS.Module) => {
          const modules = select(file);
          // Authored code can replace a module with a plain object.
          if (module instanceof Module) {
            if (modules === this.modules) this.adopt(module);
            else loadShared(module, this.shared);
          }
          return Reflect.set(modules, file, module);
        },
        defineProperty: (_, file, descriptor) =>
          Reflect.defineProperty(select(file), file, descriptor),
        deleteProperty: (_, file) => Reflect.deleteProperty(select(file), file),
        ownKeys: () => [
          ...Object.keys(this.shared).filter((file) => !this.owns(file)),
          ...Object.keys(this.modules),
        ],
        getOwnPropertyDescriptor: (_, file) =>
          Reflect.getOwnPropertyDescriptor(select(file), file),
      },
    );
  }

  /** Keep the later loads of a module in this generation. */
  private adopt(module: CompiledModule): void {
    const load = module.require.bind(module) as NodeJS.Require;
    module.require = ((name: string) =>
      this.load(Module._resolveFilename(name, module), load)) as NodeJS.Require;
    const compile = module._compile.bind(module);
    module._compile = (contents, name, format) => {
      if (esModule(contents, format)) this.loadEsModule(module);
      else compile(contents, name, format);
    };
  }

  /** Follow the interop rules of Node's `require` of an ES module. */
  private loadEsModule(module: CompiledModule): void {
    installGenerationHooks(this);
    const file = module.id;
    const source = JSON.stringify(
      generationUrl(this, pathToFileURL(file).href),
    );
    const { namespace } = evaluateBeside(
      file,
      `${this.token}-namespace`,
      `export * as namespace from ${source};`,
    ) as { namespace: Record<string, unknown> };
    if ("module.exports" in namespace)
      module.exports = namespace["module.exports"];
    else if (!("default" in namespace) || "__esModule" in namespace)
      module.exports = namespace;
    else
      module.exports = evaluateBeside(
        file,
        `${this.token}-default`,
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
