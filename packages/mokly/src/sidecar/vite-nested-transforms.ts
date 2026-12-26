import { AsyncLocalStorage } from "node:async_hooks";

import type { DevEnvironment } from "vite";

import type { ViteStylesheetValues } from "./vite-stylesheet-values.js";
import { viteFile } from "./vite-urls.js";

/**
 * The modules that a plugin hook transformed with `transformRequest`. A cached
 * module can hold their text, and Vite knows no import between them.
 */
export class ViteNestedTransforms {
  private readonly hook = new AsyncLocalStorage<true>();
  private readonly ids = new Set<string>();

  capture(environment: DevEnvironment): void {
    const { hook } = this;
    const container = environment.pluginContainer;
    const load = container.load.bind(container);
    const transform = container.transform.bind(container);
    const resolveId = container.resolveId.bind(container);
    const request = environment.transformRequest.bind(environment);
    container.load = (...args) => hook.run(true, () => load(...args));
    container.transform = (...args) => hook.run(true, () => transform(...args));
    container.resolveId = (...args) => hook.run(true, () => resolveId(...args));
    environment.transformRequest = async (url) => {
      const result = await request(url);
      const module =
        hook.getStore() && (await environment.moduleGraph.getModuleByUrl(url));
      if (module?.id) this.ids.add(module.id);
      return result;
    };
  }

  /** Whether a hook transformed one of these files, or a stylesheet value that holds one. */
  include(
    files: ReadonlyMap<string, unknown>,
    values: ViteStylesheetValues,
  ): boolean {
    return [...this.ids].some((id) =>
      [viteFile(id), ...values.files(id)].some(
        (file) => file !== undefined && files.has(file),
      ),
    );
  }
}
