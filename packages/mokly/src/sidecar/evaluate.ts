import path from "node:path";

import type * as React from "react";

import { reviewMaterialKey } from "../authoring/data.js";
import { createAuthoring } from "../authoring/definitions.js";
import { AuthoringRuntime } from "../authoring/runtime.js";

import type { BundleExports } from "./bundle-exports.js";
import type { Generation } from "./bundle.js";
import { cssModulePrefix, namedClasses } from "./css-modules.js";
import { SidecarError, detail } from "./errors.js";
import { callSiteFiles } from "./module-files.js";
import { rendererFiles } from "./part-renderers.js";
import { StoryUses } from "./story-use.js";
import { previewFiles } from "./storybook-folders.js";

/** Evaluate only after the generation's complete class-map table is installed. */
export function evaluate(generation: Generation): BundleExports {
  if (generation.exports) return generation.exports;
  if (generation.compiled.vite)
    throw new SidecarError(
      "bundle-failed",
      "Vite generation must finish asynchronous evaluation before use",
    );
  try {
    let react: typeof React | undefined;
    try {
      react = generation.require("react");
    } catch {
      /* Page-only consumers need no React. */
    }
    generation.runtime = new AuthoringRuntime(react, {});
    const storyUses = new StoryUses(generation, {
      runtime: generation.runtime,
      folder: "",
    });
    const module = { exports: {} };
    const styleAdapters = generation.registrations.styleAdapters("");
    const classes = new Map(
      [...generation.cssModules].map((file) => [
        generation.runtimeKey + cssModulePrefix + file,
        namedClasses(generation.maps![file]!),
      ]),
    );
    const require = (name: string) =>
      name === generation.runtimeKey
        ? {
            authoring: (source?: string) => ({
              ...createAuthoring(generation.runtime, source),
              reviewMaterialKey,
            }),
            css: (file: string) => generation.maps![file],
            callSiteFile: callSiteFiles(generation.params, generation.modules),
            storyUses,
            style: (name: keyof typeof styleAdapters, adapter: unknown) => {
              styleAdapters[name] = adapter;
            },
          }
        : classes.has(name)
          ? classes.get(name)
          : generation.require(name);
    const execute = new Function(
      "module",
      "exports",
      "require",
      "__dirname",
      "__filename",
      generation.code,
    );
    execute(
      module,
      module.exports,
      require,
      generation.params.sourceRoot,
      path.join(generation.params.sourceRoot, "package.json"),
    );
    return (generation.exports = { ...module.exports } as BundleExports);
  } catch (error) {
    const { compiled, params } = generation;
    const files = [
      ...params.entryFiles,
      ...params.storiesFiles,
      ...rendererFiles(params),
      ...previewFiles(compiled.storybookPreviews),
    ];
    throw new SidecarError(
      "bundle-failed",
      `${files.join(", ")}: ${detail(error)}`,
    );
  }
}
