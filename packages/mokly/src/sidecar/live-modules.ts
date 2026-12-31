import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import { isBuiltin } from "node:module";
import path from "node:path";

import type { Generation } from "./bundle.js";
import { namedClasses } from "./css-modules.js";
import type { ModulePaths } from "./module-paths.js";
import type { BrowserModules } from "./plugins.js";
import { authoringExports } from "./virtual-modules.js";

const prefix = "mokly-live";
const authoring = `${prefix}-authoring`;
const client = `${prefix}-client`;
export const liveEntryNamespace = `${prefix}-view`;

export function liveEntry(index: number): string {
  return `${liveEntryNamespace}:${index}`;
}

export function splitHandle(handle: string): [file: string, name: string] {
  const separator = handle.lastIndexOf("#");
  return [handle.slice(0, separator), handle.slice(separator + 1)];
}

function bindingFiles(generation: Generation) {
  const bindings = new Map<string, Map<string, string>>();
  for (const [handle, { path: destination }] of Object.entries(
    generation.bindings ?? {},
  )) {
    if (!generation.handles.has(handle)) continue;
    const [file, name] = splitHandle(handle);
    const entries = bindings.get(file) ?? new Map<string, string>();
    entries.set(name, destination);
    bindings.set(file, entries);
  }
  return bindings;
}

export function liveModules(
  generation: Generation,
  paths: ModulePaths,
  handles: readonly string[],
  renderer: string | undefined,
  native: boolean,
): BrowserModules {
  const bindings = bindingFiles(generation);
  const registered = new Set<string>();
  const assets = new Set(
    generation.modules.flatMap((module) =>
      module.importedAsset ? [module.path] : [],
    ),
  );
  const key = randomBytes(16).toString("hex");
  const runtimePath = `${prefix}:runtime:${key}`;
  const selfPath = `${prefix}:self:${key}`;
  const runtime = JSON.stringify(runtimePath);
  const self = JSON.stringify(selfPath);
  const roots = handles.map((handle) => splitHandle(handle));
  const rendererPath = renderer && path.resolve(paths.sourceRoot, renderer);
  const clientSource = () =>
    fs.readFile(new URL("../live/client.bundle.mjs", import.meta.url), "utf8");
  const nodeImport = (name: string) =>
    native
      ? { path: name, external: true }
      : {
          errors: [
            { text: `browser compile cannot import Node built-in ${name}` },
          ],
        };
  return {
    css(file) {
      const map = generation.maps?.[file];
      if (!map) throw new Error(`no server CSS Module class map for ${file}`);
      const named = Object.entries(namedClasses(map)).map(
        ([name, value]) => `export const ${name} = ${JSON.stringify(value)};`,
      );
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(map))});\n${named.join("\n")}`;
    },
    asset(file) {
      if (!assets.has(file))
        throw new Error(`no server asset address for ${file}`);
      return `module.exports = require(${runtime}).assetUrl(${JSON.stringify(file)});`;
    },
    source(file, contents) {
      const entries = bindings.get(paths.name(file));
      if (!entries) return contents;
      registered.add(file);
      const code =
        typeof contents === "string"
          ? contents
          : Buffer.from(contents).toString("utf8");
      return `${code}\n;require(${runtime}).bindLinks(() => require(${self}), ${JSON.stringify(Object.fromEntries(entries))});`;
    },
    setup(build) {
      build.onResolve({ filter: /^@mokly\/mokly$/ }, () => ({
        path: "authoring",
        namespace: authoring,
      }));
      build.onLoad({ filter: /.*/, namespace: authoring }, () => ({
        contents: `export {${authoringExports}} from ${runtime};`,
        loader: "js",
      }));
      build.onResolve({ filter: /^mokly-live:/ }, (args) => {
        if (args.path === runtimePath)
          return { path: "client", namespace: client };
        if (args.path === selfPath && registered.has(args.importer))
          return { path: args.importer };
        return { errors: [{ text: "Mokly's browser runtime is reserved" }] };
      });
      build.onLoad({ filter: /.*/, namespace: client }, async () => ({
        contents: await clientSource(),
        resolveDir: paths.configurationDirectory,
        loader: "js",
      }));
      build.onResolve({ filter: /^mokly-live-view:/ }, (args) => {
        if (args.kind !== "entry-point")
          return { errors: [{ text: "Mokly's browser entry is reserved" }] };
        return {
          path: args.path.slice(liveEntryNamespace.length + 1),
          namespace: liveEntryNamespace,
        };
      });
      build.onLoad({ filter: /.*/, namespace: liveEntryNamespace }, (args) => {
        const [file, name] = roots[Number(args.path)]!;
        const source = JSON.stringify(path.resolve(paths.sourceRoot, file));
        return {
          contents: [
            `import { ${JSON.stringify(name)} as definition } from ${source};`,
            `import { startView } from ${runtime};`,
            ...(rendererPath
              ? [`import renderer from ${JSON.stringify(rendererPath)};`]
              : []),
            `export const start = startView(definition${rendererPath ? ", renderer" : ""});`,
          ].join("\n"),
          resolveDir: paths.configurationDirectory,
          loader: "js",
        };
      });
      build.onResolve(
        { filter: /.*/, namespace: liveEntryNamespace },
        async (args) => {
          if (path.isAbsolute(args.path))
            return { path: await paths.resolve(args.path) };
        },
      );
      build.onResolve({ filter: /^(node:|mokly:)/ }, (args) =>
        args.path.startsWith("node:")
          ? nodeImport(args.path)
          : {
              errors: [{ text: "Mokly's generation runtime is reserved" }],
            },
      );
      build.onResolve({ filter: /^[^./]/ }, (args) => {
        if (isBuiltin(args.path)) return nodeImport(args.path);
      });
    },
  };
}
