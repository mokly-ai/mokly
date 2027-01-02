import { fileURLToPath } from "node:url";
import { types } from "node:util";

import { valueAtPath, walkDeclaringPaths } from "./registry-paths.js";
import type { DeclaringExports, ValueKey } from "./registry-paths.js";

/**
 * The installed modules that one folder graph loads through Node. Node gives
 * each graph the same copy of a module, so one object is one value in all
 * graphs whose installed modules export it.
 */
export class InstalledExports {
  private readonly modules = new Map<string, DeclaringExports>();
  private readonly found = new WeakMap<object, ValueKey>();

  constructor(private readonly name: (file: string) => string) {}

  load(url: string, namespace: Record<string, unknown>): void {
    // An `import()` gives the result of a `then` export, which can have getters.
    if (!url.startsWith("file:") || !types.isModuleNamespaceObject(namespace))
      return;
    let file: string;
    try {
      file = this.name(fileURLToPath(url));
    } catch {
      // A module outside each dependency root has no name that both sides share.
      return;
    }
    const { search, hash } = new URL(url);
    this.modules.set(file + search + hash, {
      namespace,
      names: Object.keys(namespace),
    });
  }

  /** The paths from the exports of these modules to each of `values`. */
  keys(values: ReadonlySet<object>): ReadonlyMap<object, readonly ValueKey[]> {
    const keys = new Map<object, ValueKey[]>();
    walkDeclaringPaths(this.modules, (value, key) => {
      if (values.has(value)) {
        const known = keys.get(value);
        if (known) known.push(key);
        else keys.set(value, [key]);
      }
      // The elements of binary data are no objects, and there can be millions.
      return !ArrayBuffer.isView(value);
    });
    for (const [value, [key]] of keys) this.found.set(value, key!);
    return keys;
  }

  /** Whether an export of one of these modules leads to the value now. */
  has(value: object): boolean {
    const key = this.found.get(value);
    return (
      (key !== undefined && valueAtPath(this.modules, key) === value) ||
      this.keys(new Set([value])).has(value)
    );
  }
}
