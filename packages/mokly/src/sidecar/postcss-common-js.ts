import { types } from "node:util";

type Names = Record<string, unknown>;

const namespaces = new WeakMap<object, Names>();
const fixedNamespaces = new WeakMap<object, Names>();

/** The names of a CommonJS module for a module that runs without a bundle, which can change them. */
export function commonJsNames(module: Names): Names {
  let names = namespaces.get(module);
  if (!names) {
    names = Object.defineProperties(
      {},
      {
        ...Object.getOwnPropertyDescriptors(Object(module.default)),
        default: { value: module.default, enumerable: true },
      },
    ) as Names;
    namespaces.set(module, names);
  }
  return names;
}

/**
 * The names of a CommonJS module for an `import()` of a bundled module. The bundle of the file has
 * only the default export. Node reads the names in the source and gives them in a fixed object.
 */
export function importedNames(module: Names): Names {
  let names = fixedNamespaces.get(module);
  if (!names) {
    names = Object.freeze(
      Object.create(null, {
        ...exportedNames(Object(module.default) as Names),
        default: { value: module.default, enumerable: true },
        [Symbol.toStringTag]: { value: "Module" },
      }),
    ) as Names;
    fixedNamespaces.set(module, names);
  }
  return names;
}

function exportedNames(exports: Names): PropertyDescriptorMap {
  const list =
    Array.isArray(exports) ||
    ArrayBuffer.isView(exports) ||
    types.isStringObject(exports);
  let own: [string, PropertyDescriptor | undefined][];
  try {
    own = Reflect.ownKeys(exports)
      .filter((name) => typeof name === "string")
      .filter((name) => !list || !/^(\d+|length)$/.test(name))
      .map((name) => [name, Object.getOwnPropertyDescriptor(exports, name)]);
  } catch {
    // A proxy can refuse to name its properties.
    return {};
  }
  return Object.fromEntries(
    own.flatMap(([name, property]) => {
      const { enumerable = false, get, value } = property ?? {};
      const late = get !== undefined || types.isProxy(exports);
      // JavaScript gives a function some properties, such as its own `name`.
      if (typeof exports === "function" && !enumerable && name in Function)
        return [];
      // The promise of the `import()` would call a function with this name.
      if (name === "then" && (late || typeof value === "function")) return [];
      return [
        [
          name,
          late
            ? { enumerable, get: () => read(exports, name) }
            : { enumerable, value: value as unknown },
        ],
      ];
    }),
  );
}

/** Node gives no value for a getter that throws. */
function read(exports: Names, name: string): unknown {
  try {
    return exports[name];
  } catch {
    return undefined;
  }
}
