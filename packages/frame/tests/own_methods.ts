const NAMES = [
  "getBoundingClientRect",
  "getClientRects",
  "matches",
  "scrollBy",
] as const;

/**
 * The probe calls the methods of an element from the DOM prototype. Give this
 * window a prototype whose methods follow the double that a test sets on the
 * element itself. Happy DOM shares its own prototype between windows.
 */
export function followOwnMethods(win: Window & typeof globalThis): void {
  const prototype = Object.create(win.Element.prototype) as Element;
  for (const name of NAMES) {
    const inherited: unknown = Reflect.get(prototype, name);
    Object.defineProperty(prototype, name, {
      value(this: Element, ...args: unknown[]): unknown {
        const method: unknown = Object.hasOwn(this, name)
          ? this[name]
          : inherited;
        return (method as (...args: unknown[]) => unknown).apply(this, args);
      },
    });
  }
  Object.defineProperty(win, "Element", { value: { prototype } });
}
