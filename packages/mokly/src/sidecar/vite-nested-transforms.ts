import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";

import type { DevEnvironment } from "vite";

import type { ViteStylesheetValues } from "./vite-stylesheet-values.js";
import { viteFile } from "./vite-urls.js";

/**
 * The modules that a plugin hook transformed with `transformRequest`. A cached
 * module can hold their text, and Vite knows no import between them.
 */
export class ViteNestedTransforms {
  /** The modules whose hooks run now, from the outer to the inner one. */
  private readonly hook = new AsyncLocalStorage<readonly string[]>();
  private readonly ids = new Set<string>();
  /** The state of each file that a stylesheet request reported, after the last one. */
  readonly reported = new Map<string, string | null>();
  /** The modules that the hooks of a module ever transformed, by its id. */
  private readonly requested = new Map<string, Set<string>>();

  capture(environment: DevEnvironment): void {
    const { hook } = this;
    const run = <T>(id: string | undefined, call: () => T): T =>
      hook.run([...(hook.getStore() ?? []), ...(id ? [id] : [])], call);
    const container = environment.pluginContainer;
    const load = container.load.bind(container);
    const transform = container.transform.bind(container);
    const resolveId = container.resolveId.bind(container);
    const request = environment.transformRequest.bind(environment);
    container.load = (...args) => run(args[0], () => load(...args));
    container.transform = (...args) => run(args[1], () => transform(...args));
    container.resolveId = (...args) => run(args[1], () => resolveId(...args));
    environment.transformRequest = async (url) => {
      const result = await request(url);
      const callers = hook.getStore();
      if (!callers) return result;
      const module = await environment.moduleGraph.getModuleByUrl(url);
      if (!module?.id) return result;
      this.ids.add(module.id);
      for (const caller of callers) {
        const requested = this.requested.get(caller) ?? new Set();
        this.requested.set(caller, requested.add(module.id));
      }
      return result;
    };
  }

  /** The files of these modules, and the files that a stylesheet value among them holds. */
  files(values: ViteStylesheetValues, ids = this.ids): Set<string> {
    const files = new Set<string>();
    for (const id of ids)
      for (const file of [viteFile(id), ...values.files(id)])
        // A module id has forward slashes on Windows, unlike the path of a read.
        if (file) files.add(path.normalize(file));
    return files;
  }

  /**
   * The files of the modules that the hooks of `module` transformed, also in an
   * earlier request, because a plugin can keep their text.
   */
  filesOf(module: string, values: ViteStylesheetValues): Set<string> {
    const ids = new Set<string>();
    const callers = new Set([module]);
    for (const caller of callers)
      for (const id of this.requested.get(caller) ?? []) {
        ids.add(id);
        callers.add(id);
      }
    return this.files(values, ids);
  }
}
