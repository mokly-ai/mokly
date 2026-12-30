import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";

import type { DevEnvironment, ViteDevServer } from "vite";

import { invalidateViteImporters } from "./vite-invalidation.js";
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
  /** The stylesheets that a request transformed. */
  private readonly stylesheets = new Set<string>();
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
    environment.transformRequest = async (url, ...rest) => {
      const result = await request(url, ...rest);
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

  /** Let Vite read each of these modules again. A plugin can still keep its text. */
  invalidate(server: ViteDevServer): void {
    invalidateViteImporters(server, [...this.ids]);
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
   * The files of the modules that the hooks of a stylesheet transformed, for each
   * stylesheet request so far and for the one of `stylesheet`. A plugin can keep
   * their text for a later stylesheet.
   */
  stylesheetFiles(
    stylesheet: string,
    values: ViteStylesheetValues,
  ): Set<string> {
    const ids = new Set<string>();
    const callers = new Set(this.stylesheets.add(stylesheet));
    for (const caller of callers)
      for (const id of this.requested.get(caller) ?? []) {
        ids.add(id);
        callers.add(id);
      }
    return this.files(values, ids);
  }
}
