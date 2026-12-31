import type { OnLoadResult, OnResolveArgs } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import type { ModulePaths } from "./module-paths.js";
import type { BundleInputs } from "./plugins.js";
import { cssModuleSource } from "./virtual-modules.js";

/** Marks the imports of the code that `stylesheetLoader` generates. */
const generated = Symbol("mokly-css");

/** The namespace that owns an import. The generated code of a stylesheet has its own. */
export function generatedNamespace(
  args: Pick<OnResolveArgs, "namespace" | "pluginData">,
): string {
  return args.pluginData === generated ? "mokly-css" : args.namespace;
}

/** Record the bytes of a resolved stylesheet and give its JavaScript exports. */
export function stylesheetLoader(
  params: BundleParams,
  inputs: BundleInputs,
  paths: ModulePaths,
  browserCss?: (file: string) => string,
): (path: string) => Promise<OnLoadResult> {
  const loaders = params.moduleResolution.loaders;
  return async (path) => {
    const contents = await inputs.sources.read(path);
    inputs.files.set(path, contents);
    if (
      !path.endsWith(".module.css") ||
      loaders[".css"] === "empty" ||
      loaders[".module.css"] === "empty"
    )
      return { contents: "export default {};", loader: "js" };
    const file = paths.name(path);
    inputs.cssModules.add(file);
    return {
      contents: browserCss ? browserCss(file) : cssModuleSource(file),
      loader: "js",
      pluginData: generated,
    };
  };
}
