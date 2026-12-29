import { fileURLToPath } from "node:url";

import { declaringModule, installedModule } from "./installed-modules.js";
import type { InstalledModule } from "./installed-modules.js";
import type { DeclaringExports } from "./registry-paths.js";

/** The installed modules that one folder graph loads through Node. */
export class InstalledExports {
  /** The declaring modules of the story components, by portable name. */
  readonly declaring = new Map<string, DeclaringExports>();
  private readonly entries = new Set<InstalledModule>();
  private readonly loaders = new WeakMap<object, Set<string>>();
  private components: ReadonlySet<object> = new Set();

  constructor(private readonly name: (file: string) => string) {}

  async load(url: string, namespace: Record<string, unknown>): Promise<void> {
    if (!url.startsWith("file:")) return;
    const module = installedModule(url, namespace);
    if (this.entries.has(module)) return;
    this.entries.add(module);
    await this.declare(module);
  }

  /** Find the keys of these components, now and in each module that loads later. */
  async use(components: ReadonlySet<object>): Promise<void> {
    this.components = components;
    for (const module of this.entries) await this.declare(module);
  }

  /** The modules that the graph imports and whose exports reach the component. */
  modules(component: object): Iterable<string> {
    return this.loaders.get(component) ?? [];
  }

  private async declare(module: InstalledModule): Promise<void> {
    for (const component of this.components) {
      const paths = module.paths(component);
      if (!paths.length) continue;
      const loader = this.portable(module);
      if (loader === undefined) continue;
      const loaders = this.loaders.get(component);
      if (loaders) loaders.add(loader);
      else this.loaders.set(component, new Set([loader]));
      for (const path of paths) await this.bind(module, path, component);
    }
  }

  /** Give every name that the declaring module binds to the component, not only `path`. */
  private async bind(
    module: InstalledModule,
    path: readonly string[],
    component: object,
  ): Promise<void> {
    let declaring: InstalledModule | undefined;
    try {
      declaring = await declaringModule(module, path);
    } catch {
      // Node can load a file that the parser does not read, or a file that is gone.
      return;
    }
    const name = declaring && this.portable(declaring);
    if (!declaring || name === undefined) return;
    const { declared } = (await declaring.syntax()) ?? {};
    const names = new Set(this.declaring.get(name)?.names);
    for (const [exportName] of declaring.paths(component))
      if (exportName !== undefined && (!declared || declared.has(exportName)))
        names.add(exportName);
    this.declaring.set(name, {
      namespace: declaring.namespace,
      names: [...names],
    });
  }

  private portable({ url }: InstalledModule): string | undefined {
    try {
      return this.name(fileURLToPath(url));
    } catch {
      // A module outside each dependency root has no name that both sides share.
    }
  }
}
