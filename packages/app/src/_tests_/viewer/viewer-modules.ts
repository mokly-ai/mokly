import { registerHooks } from "node:module";

/** Load the viewer's ES modules in the app test runtime with the router double. */
export function registerViewerModules(
  doubles: ReadonlyMap<string, string> = new Map(),
) {
  const router = new URL("../press-doubles.ts", import.meta.url).href;
  return registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "expo-router")
        return { url: router, shortCircuit: true };
      const resolved = next(
        specifier,
        specifier.startsWith("@mokly/") &&
          !context.conditions.includes("import")
          ? { ...context, conditions: [...context.conditions, "import"] }
          : context,
      );
      const double = doubles.get(resolved.url);
      return double ? { url: double, shortCircuit: true } : resolved;
    },
  });
}
