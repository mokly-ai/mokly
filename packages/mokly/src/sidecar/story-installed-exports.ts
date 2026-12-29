import { fileURLToPath } from "node:url";

import { comparePaths, walkDeclaringPaths } from "./registry-paths.js";
import type { ValueKey } from "./registry-paths.js";

type Namespace = Readonly<Record<string, unknown>>;

/** The name that Node adds to the namespace of a CommonJS module. */
const commonJsExports = "module.exports";

/** One module that Node loaded, with the values that its exports reach. */
class InstalledModule {
  private reached: ReadonlySet<object> | undefined;

  constructor(private readonly namespace: Namespace) {}

  has(value: object): boolean {
    if (!this.reached) {
      const reached = new Set<object>();
      this.walk((candidate) => reached.add(candidate));
      this.reached = reached;
    }
    return this.reached.has(value);
  }

  keys(value: object, module: string): ValueKey[] {
    const keys: ValueKey[] = [];
    if (this.has(value))
      this.walk((candidate, key) => {
        if (candidate === value) keys.push({ ...key, module });
      });
    return keys;
  }

  private walk(visit: (value: object, key: ValueKey) => void): void {
    const { namespace } = this;
    const names = Object.keys(namespace).filter(
      (name) => name !== commonJsExports,
    );
    walkDeclaringPaths(new Map([["", { namespace, names }]]), (value, key) => {
      visit(value, key);
      // The elements of binary data are no objects, and there can be millions.
      return !ArrayBuffer.isView(value);
    });
  }
}

/** Node keeps each loaded module for the life of the process. */
const loaded = new Map<string, InstalledModule>();

/**
 * The installed modules that one folder graph loads through Node. Node gives
 * each graph the same copy of a module, so one object is one value in all
 * graphs whose installed modules export it.
 */
export class InstalledExports {
  private readonly modules = new Map<
    InstalledModule,
    { file: string; name: string }
  >();

  constructor(private readonly name: (file: string) => string) {}

  load(url: string, namespace: Namespace): void {
    if (!url.startsWith("file:")) return;
    let file: string;
    try {
      file = this.name(fileURLToPath(url));
    } catch {
      // A module outside each dependency root has no name that both sides share.
      return;
    }
    let module = loaded.get(url);
    if (!module) loaded.set(url, (module = new InstalledModule(namespace)));
    const { search, hash } = new URL(url);
    this.modules.set(module, { file, name: file + search + hash });
  }

  /** Whether an export of a module that the graph loads reaches the value. */
  has(value: object): boolean {
    return [...this.modules.keys()].some((module) => module.has(value));
  }

  /** The paths from the exports of these modules to the value, in sorted order. */
  keys(value: object): ValueKey[] {
    return [...this.modules]
      .flatMap(([module, { name }]) => module.keys(value, name))
      .sort(comparePaths);
  }

  /** The files of the modules whose exports reach the value. */
  files(value: object): string[] {
    return [...this.modules].flatMap(([module, { file }]) =>
      module.has(value) ? [file] : [],
    );
  }
}
