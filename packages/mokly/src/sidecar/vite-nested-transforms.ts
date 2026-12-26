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

  /** The files of these modules, and the files that a stylesheet value among them holds. */
  files(values: ViteStylesheetValues): Set<string> {
    const files = new Set<string>();
    for (const id of this.ids)
      for (const file of [viteFile(id), ...values.files(id)])
        if (file) files.add(file);
    return files;
  }
}
