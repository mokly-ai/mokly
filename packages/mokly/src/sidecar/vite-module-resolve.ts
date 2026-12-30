import path from "node:path";

import { jsxRuntimeMode } from "./jsx-module-source.js";
import { inside } from "./path-scope.js";
import { authoringModulePath } from "./virtual-modules.js";
import { viteStylesheet, viteStylesheetValue } from "./vite-css-paths.js";
import { viteExternal, viteExternalFile } from "./vite-external.js";
import type { ViteInputs } from "./vite-plugin.js";
import { viteReactImport } from "./vite-react-peers.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteCss, viteFile, viteId, viteModuleSuffix } from "./vite-urls.js";

/** Resolve protected library imports at both Vite's hook and the runner boundary. */
export async function resolveViteLibrary(
  input: ViteInputs,
  source: string,
  importer?: string,
  resolve = input.lookup.resolve.bind(input.lookup),
): Promise<string | undefined> {
  if (source === "@mokly/mokly") {
    const file = await authoringModulePath(
      input.paths.sourceRoot,
      viteFile(importer ?? "") ?? "",
      input.paths,
    );
    const suffix = viteModuleSuffix(importer ?? "");
    const args = file && suffix ? [file, file + suffix] : [file];
    return (
      "\0mokly-authoring:" +
      args
        .map((argument) =>
          JSON.stringify(argument)
            .replaceAll("?", "\\u003f")
            .replaceAll("#", "\\u0023"),
        )
        .join(",")
    );
  }
  const file = viteFile(importer ?? "");
  const react = viteReactImport(
    source,
    input.peers,
    !!file && input.paths.repositoryOwned(file),
  );
  if (react) return react;
  const style = await input.styles.resolve(
    source,
    importer,
    resolve,
    input.external,
  );
  if (!style) return;
  const original = input.styles.file(style);
  const target = original && viteFile(original);
  return target
    ? (input.jsxSources.wrap(input, source, style, importer, target) ?? style)
    : style;
}

export async function resolveViteModule(
  input: ViteInputs,
  source: string,
  importer: string | undefined,
  resolve: ViteLookup["resolve"],
) {
  const { params, paths, lookup, external: native, resolutions } = input;
  if (viteExternalFile(source) || input.styles.file(source)) return source;
  const resolution = await resolve(source, importer);
  if (!resolution) return null;
  const { resolved } = resolution;
  const confined = viteFile(resolved.id);
  if (!confined) return resolved;
  const authoredBy = importer && viteFile(importer);
  if (
    authoredBy &&
    !source.includes("\0") &&
    !(path.isAbsolute(source) && inside(paths.sourceRoot, source))
  ) {
    const id = viteId(importer!);
    let imports = resolutions.get(id);
    if (!imports) resolutions.set(id, (imports = new Map()));
    const { source: name, reached } = resolution;
    imports.set(source, { name, reached, target: resolved.id });
  }
  await paths.dependencyUsage.resolved(
    resolution.source,
    importer
      ? path.dirname(importer)
      : path.resolve(params.sourceRoot, params.configurationDirectory),
    confined,
  );
  if (viteStylesheet(confined))
    return {
      ...resolved,
      external: false,
      id: viteStylesheetValue(resolved.id) ? resolved.id : viteCss(confined),
    };
  const external =
    !lookup.mockFiles.has(confined) &&
    !paths.repositoryOwned(confined) &&
    (await native(resolution.source, importer));
  const id = external
    ? viteExternal(await paths.resolve(external))
    : resolved.external && !paths.repositoryOwned(confined)
      ? viteExternal(confined)
      : resolved.id;
  return {
    ...resolved,
    external: false,
    id: input.jsxSources.wrap(input, source, id, importer, confined) ?? id,
  };
}

export async function resolveViteJsxSource(
  input: ViteInputs,
  source: string,
  importer: string | undefined,
): Promise<string | undefined> {
  const caller = importer && viteFile(importer);
  if (
    !jsxRuntimeMode(source) ||
    !caller ||
    !input.paths.repositoryOwned(caller)
  )
    return;
  const result = await resolveViteModule(
    input,
    source,
    importer,
    input.lookup.resolve.bind(input.lookup),
  );
  if (result && typeof result !== "string" && input.jsxSources.has(result.id))
    return result.id;
}
