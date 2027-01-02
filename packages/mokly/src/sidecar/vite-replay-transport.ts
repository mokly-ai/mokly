import type * as ViteRunner from "vite/module-runner";

import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";

import { SidecarError } from "./errors.js";
import { fetchKey, viteName, ViteVirtualImporters } from "./vite-urls.js";

/** Answer the requests of Vite's module runner from the fetches of a recipe. */
export function replayTransport(
  recipe: ViteRecipe,
  names: { name(file: string): string },
): ViteRunner.ModuleRunnerTransport {
  const virtualImporters = new ViteVirtualImporters();
  for (const { result, importer } of recipe.modules)
    virtualImporters.record(result, importer);
  const records = new Map(
    recipe.modules.map((record) => [
      fetchKey(record.url, record.importer),
      record.result,
    ]),
  );
  return {
    async invoke(payload) {
      const invocation: unknown =
        payload.type === "custom" ? payload.data : undefined;
      if (
        !invocation ||
        typeof invocation !== "object" ||
        !("name" in invocation)
      )
        throw new SidecarError(
          "bundle-failed",
          "Vite replay: unknown invocation",
        );
      if (invocation.name === "getBuiltins")
        return { result: recipe.builtins ?? [] };
      const args = "data" in invocation ? invocation.data : undefined;
      if (
        invocation.name !== "fetchModule" ||
        !Array.isArray(args) ||
        typeof args[0] !== "string" ||
        (args[1] !== undefined && typeof args[1] !== "string")
      )
        throw new SidecarError(
          "bundle-failed",
          "Vite replay: unknown module request",
        );
      const result = records.get(fetchKey(args[0], args[1]));
      if (!result) {
        const id = args[1] ?? args[0];
        throw new SidecarError(
          "bundle-failed",
          `${viteName(names, id, virtualImporters.file(id))}: Vite recipe has no recorded module fetch`,
        );
      }
      return {
        result:
          "code" in result ? { ...result, invalidate: false } : { ...result },
      };
    },
  };
}
