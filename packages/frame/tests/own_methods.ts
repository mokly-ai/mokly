const NAMES = [
  "getBoundingClientRect",
  "getClientRects",
  "matches",
  "scrollBy",
] as const;

/**
 * The probe calls the methods of an element from the DOM prototype. Let each
 * of these methods follow the double that a test sets on the element itself.
 */
export function followOwnMethods(win: Window & typeof globalThis): void {
  const { prototype } = win.Element;
  for (const name of NAMES) {
    const inherited: unknown = Reflect.get(prototype, name);
    Object.defineProperty(prototype, name, {
      configurable: true,
      writable: true,
      value(this: Element, ...args: unknown[]): unknown {
        const method: unknown = Object.hasOwn(this, name)
          ? this[name]
          : inherited;
        return (method as (...args: unknown[]) => unknown).apply(this, args);
      },
    });
  }
}
