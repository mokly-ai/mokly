import { brand, definitionData } from "../authoring/runtime.js";
import type { DefinitionData } from "../authoring/runtime.js";
import type { Definitions } from "../generated/sidecar/Definitions.js";

import type { Generation } from "./bundle.js";
import { containsDefinition } from "./definition-arrays.js";
import { validateFields } from "./definition-fields.js";
import { serialize } from "./describe-records.js";
import { SidecarError, detail, handleLocation } from "./errors.js";
import { evaluate } from "./evaluate.js";
import { ExportNameCache } from "./export-name-cache.js";
import { orderedExports } from "./export-order.js";
import { unknownLinkDefinition } from "./render-session.js";
import { describeStoryFile } from "./stories.js";
import { repositoryLoads } from "./vite-node-loads.js";

/** One bounded cache of parsed export names lasts for the sidecar process. */
const exportNameCache = new ExportNameCache();

const groups = {
  screen: "screens",
  component: "components",
  page: "pages",
  useCase: "useCases",
  folder: "folders",
} as const;

export async function describe(
  generation: Generation,
  cache: ExportNameCache = exportNameCache,
): Promise<Definitions> {
  if (generation.definitions) return generation.definitions;

  function withSource<T>(source: string | undefined, run: () => T): T {
    try {
      return run();
    } catch (error) {
      if (error instanceof SidecarError) throw error;
      const location =
        source ??
        generation.params.entryFiles
          .concat(generation.params.storiesFiles)
          .join(", ");
      throw new SidecarError("bundle-failed", `${location}: ${detail(error)}`);
    }
  }

  return withSource(undefined, () => {
    const exports = evaluate(generation);
    const result: Definitions = {
      screens: [],
      components: [],
      pages: [],
      useCases: [],
      folders: [],
      stories: [],
      diagnostics: [],
    };
    const collected: {
      value: object;
      data: DefinitionData;
      module: string;
      exportName: string;
    }[] = [];
    generation.registrations.registerEntries(() => {
      for (const [module, values] of Object.entries(exports.entries).sort(
        ([a], [b]) => (a < b ? -1 : 1),
      )) {
        withSource(module, () => {
          const folder = generation.entryGraphs.get(module) ?? "";
          let count = 0;
          for (const [exportName, value] of orderedExports(
            generation.sources.get(module) ?? "",
            values,
            module,
            cache,
          )) {
            const location = `${module} export ${exportName}`;
            if (containsDefinition(value)) {
              result.diagnostics.push({
                code: "array-export",
                module,
                exportName,
                message: `${location}: export ${exportName} is an array; export one definition per export`,
              });
              continue;
            }
            const data = definitionData(value);
            if (!data) {
              if (
                value &&
                (typeof value === "object" || typeof value === "function") &&
                brand in value
              )
                result.diagnostics.push({
                  code: "invalid-definition",
                  module,
                  exportName,
                  message: `${location}: export ${exportName} is not a Mokly definition`,
                });
              continue;
            }
            count += 1;
            const registered = generation.registrations.get(value, folder);
            if (registered) {
              const previous = handleLocation(registered.handle);
              if (!previous.startsWith(`${module} export `))
                result.diagnostics.push({
                  code: "duplicate-export",
                  module,
                  exportName,
                  message: `definition ${data.input.title} is exported by two entry modules:\n${[
                    previous,
                    location,
                  ]
                    .sort()
                    .map((item) => `  ${item}`)
                    .join("\n")}`,
                });
              continue;
            }
            const handle = `${module}#${exportName}`;
            generation.handles.set(handle, value as object);
            generation.registrations.register(
              value as object,
              { handle },
              folder,
              data.source,
            );
            collected.push({
              value: value as object,
              data,
              module,
              exportName,
            });
          }
          if (!count)
            result.diagnostics.push({
              code: "empty-module",
              module,
              message: `${module} exports no Mokly definition`,
            });
        });
      }
    });
    for (const { value, data, module, exportName } of collected) {
      withSource(module, () => {
        const diagnostics = validateFields(data, module, exportName);
        result.diagnostics.push(...diagnostics);
        if (
          diagnostics.some(
            (diagnostic) =>
              diagnostic.code !== "invalid-field" &&
              !(
                diagnostic.code === "invalid-variants" &&
                diagnostic.message === "a variant cannot declare variants"
              ),
          )
        )
          return;
        try {
          const record = serialize(
            generation,
            value,
            data,
            generation.entryGraphs.get(module) ?? "",
            diagnostics.length > 0,
          );
          result[groups[data.kind as keyof typeof groups]].push(record);
        } catch (error) {
          result.diagnostics.push({
            code:
              error instanceof SidecarError
                ? (error.code as "component-props")
                : "component-props",
            module,
            exportName,
            message: detail(error),
          });
        }
      });
    }
    for (const [folder, graph] of generation.graphs.size
      ? generation.graphs
      : [["", generation] as const]) {
      for (const deferred of graph.runtime.links.values()) {
        withSource(deferred.source, () => {
          if (
            typeof deferred.target !== "object" ||
            !deferred.target ||
            generation.registrations.get(deferred.target, folder)
          )
            return;
          const module = deferred.source ?? "unknown module";
          result.diagnostics.push({
            code: "unknown-link-definition",
            module,
            message: unknownLinkDefinition(
              generation,
              folder,
              deferred.target,
              module,
            ).message,
          });
        });
      }
    }
    for (const [file, module] of Object.entries(exports.stories)) {
      withSource(file, () =>
        describeStoryFile(
          generation,
          file,
          module,
          exports.previews,
          result,
          cache,
        ),
      );
    }
    const registrations = generation.storyComponents.registrationInputs(
      generation.params.storiesFiles,
    );
    if (registrations.length) result.storyRegistrations = registrations;
    const loads = repositoryLoads(generation);
    if (loads) result.repositoryLoads = loads;
    if (generation.bindings)
      generation.storyComponents.bind(generation.bindings);
    generation.sources.clear();
    return (generation.definitions = result);
  });
}
