import { types } from "node:util";

export interface ValueKey {
  module: string;
  exportName: string;
  members: readonly string[];
}

export interface DeclaringExports {
  namespace: Readonly<Record<string, unknown>>;
  names: readonly string[];
  /** The files that import the module, when it is no file itself. */
  importers?: readonly string[];
}

export const absent = Symbol("missing declaring path");
export const forwardRefType = Symbol.for("react.forward_ref");
const memoType = Symbol.for("react.memo");

type Modules = ReadonlyMap<string, DeclaringExports>;

export interface ComponentChain<T> {
  head: readonly T[];
  members: readonly T[];
}

export class DeclaringPathIndex {
  private readonly paths = new WeakMap<object, ValueKey[]>();

  constructor(private readonly modules: Modules) {
    walkDeclaringPaths(modules, (value, key) => {
      const keys = this.paths.get(value);
      if (keys) keys.push(key);
      else this.paths.set(value, [key]);
    });
  }

  keys(value: object): readonly ValueKey[] {
    return this.paths.get(value) ?? [];
  }

  value(key: ValueKey): unknown {
    return valueAtPath(this.modules, key);
  }

  /** The file of a key, or the files that import its module without a file. */
  files({ module }: ValueKey): readonly string[] {
    return (
      this.modules.get(module)?.importers ?? [module.split(/[?#]/u, 1)[0]!]
    );
  }
}

export function objectValue(value: unknown): value is object {
  return (
    (typeof value === "object" && value !== null) || typeof value === "function"
  );
}

function dataProperty(value: object, name: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(value, name);
  return descriptor && "value" in descriptor ? descriptor.value : absent;
}

export function reactType(value: object): unknown {
  return types.isProxy(value) ? absent : dataProperty(value, "$$typeof");
}

export function innerType(value: object): object | undefined {
  const tag = reactType(value);
  const inner =
    tag === memoType
      ? dataProperty(value, "type")
      : tag === forwardRefType
        ? dataProperty(value, "render")
        : undefined;
  return objectValue(inner) ? inner : undefined;
}

export function componentValues(value: unknown): Set<object> {
  const values = new Set<object>();
  while (objectValue(value) && !values.has(value)) {
    values.add(value);
    value = innerType(value);
  }
  return values;
}

/** A story use requires one chain to contain the other chain's head. */
export function matchesComponentChain<T>(
  type: object,
  values: ReadonlySet<unknown>,
  registration: ComponentChain<T>,
  resolve: (key: T) => unknown,
): boolean {
  return (
    registration.members.some((member) => resolve(member) === type) ||
    registration.head.some((head) => values.has(resolve(head)))
  );
}

export function valueAtPath(modules: Modules, key: ValueKey): unknown {
  const exports = modules.get(key.module);
  if (
    !exports?.names.includes(key.exportName) ||
    !Object.hasOwn(exports.namespace, key.exportName)
  )
    return absent;
  let value = exports.namespace[key.exportName];
  for (const name of key.members) {
    if (!objectValue(value) || types.isProxy(value)) return absent;
    value = dataProperty(value, name);
  }
  return value;
}

/** Walk every eligible path. Read each object's properties once per walk. */
export function walkDeclaringPaths(
  modules: Modules,
  visit: (value: object, key: ValueKey) => void,
): void {
  const properties = new WeakMap<object, [string, object][]>();
  function walk(value: unknown, key: ValueKey) {
    if (!objectValue(value)) return;
    visit(value, key);
    if (key.members.length === 3 || types.isProxy(value)) return;
    let children = properties.get(value);
    if (!children) {
      children = [];
      for (const name of Object.getOwnPropertyNames(value).sort()) {
        const child = dataProperty(value, name);
        if (objectValue(child)) children.push([name, child]);
      }
      properties.set(value, children);
    }
    for (const [name, child] of children)
      walk(child, { ...key, members: [...key.members, name] });
  }
  for (const module of [...modules.keys()].sort()) {
    const { namespace, names } = modules.get(module)!;
    for (const exportName of [...names].sort())
      if (Object.hasOwn(namespace, exportName))
        walk(namespace[exportName], { module, exportName, members: [] });
  }
}

export function comparePaths(a: ValueKey, b: ValueKey): number {
  const first = [a.module, a.exportName, ...a.members];
  const second = [b.module, b.exportName, ...b.members];
  for (let i = 0; i < Math.min(first.length, second.length); i++) {
    if (first[i]! < second[i]!) return -1;
    if (first[i]! > second[i]!) return 1;
  }
  return first.length - second.length;
}
