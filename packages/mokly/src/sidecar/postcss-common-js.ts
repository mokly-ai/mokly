const namespaces = new WeakMap<object, Record<string, unknown>>();

/**
 * The names that Node gives to a CommonJS module. The bundle has only the default export. Node
 * reads the names in the source, so it never finds an index or a built-in property of a function.
 */
export function commonJsNames(
  module: Record<string, unknown>,
): Record<string, unknown> {
  let names = namespaces.get(module);
  if (!names) {
    names = Object.freeze(
      Object.create(null, {
        ...ownNames(Object(module.default) as Record<string, unknown>),
        default: { value: module.default, enumerable: true },
        [Symbol.toStringTag]: { value: "Module" },
      }),
    ) as Record<string, unknown>;
    namespaces.set(module, names);
  }
  return names;
}

/** Whether the promise of an `import()` would call the module as another promise. */
export function thenable(names: Record<string, unknown>): boolean {
  const then = Object.getOwnPropertyDescriptor(names, "then");
  return !!then?.get || typeof then?.value === "function";
}

function ownNames(exports: Record<string, unknown>): PropertyDescriptorMap {
  let own;
  try {
    own = Object.entries(Object.getOwnPropertyDescriptors(exports));
  } catch {
    // A proxy can refuse to name its properties.
    return {};
  }
  return Object.fromEntries(
    own
      .filter(([name, { enumerable }]) =>
        enumerable ? !/^\d+$/.test(name) : !(name in Function),
      )
      .map(([name, { enumerable = false, get, value }]) => [
        name,
        get
          ? { enumerable, get: () => read(exports, name) }
          : { enumerable, value: value as unknown },
      ]),
  );
}

/** Node gives no value for a getter that throws. */
function read(exports: Record<string, unknown>, name: string): unknown {
  try {
    return exports[name];
  } catch {
    return undefined;
  }
}
