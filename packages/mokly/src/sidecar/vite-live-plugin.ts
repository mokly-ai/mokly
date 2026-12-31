import { randomBytes } from "node:crypto";
import path from "node:path";

import type { Plugin, Rollup } from "vite";

import type { CompileSources } from "./compile-sources.js";
import { liveEntrySource } from "./live-entry-source.js";
import { liveCssSource } from "./live-modules.js";
import type { liveModuleInputs } from "./live-modules.js";
import { storybookMockRuntime } from "./storybook-vite-mock-runtime.js";
import { authoringExports } from "./virtual-modules.js";
import { viteAssetFile } from "./vite-assets.js";
import {
  viteCssEnabled,
  viteCssModule,
  viteStylesheet,
  viteStylesheetValue,
} from "./vite-css-paths.js";
import type { liveViteNodeImports } from "./vite-live-node.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteFile, viteId } from "./vite-urls.js";

type HookOptions = NonNullable<Parameters<Rollup.PluginContext["resolve"]>[2]>;
type ClassMaps = Readonly<Record<string, Record<string, string>>> | undefined;

const clientId = "\0mokly-live-client";
const authoringId = "\0mokly-live-authoring";
const valuesPrefix = "\0mokly-live-value:";
const react = /^react(?:-dom)?(?:\/.*)?$/u;
const rawModule = /\.(?:[cm]?[jt]sx?|json)$/u;

export function liveVitePlugin({
  entries,
  renderer,
  lookup,
  modules,
  maps,
  named,
  node,
  sources,
}: {
  entries: ReadonlyMap<string, string>;
  renderer: string | undefined;
  lookup: ViteLookup;
  modules: ReturnType<typeof liveModuleInputs>;
  maps: ClassMaps;
  named: ClassMaps;
  node: ReturnType<typeof liveViteNodeImports>;
  sources: CompileSources;
}): Plugin[] {
  const { paths } = lookup;
  const directoryAnchor = path.join(
    paths.configurationDirectory,
    "package.json",
  );
  const access = `mokly-live:client:${randomBytes(16).toString("hex")}`;
  const values = new Map<string, string>();
  const peers = new Map<string, Promise<Rollup.ResolvedId | null>>();
  const materialize = (file: string, code: () => string) => {
    const virtual =
      valuesPrefix + Buffer.from(paths.name(file)).toString("base64url");
    if (!values.has(virtual)) values.set(virtual, code());
    return { id: virtual, moduleSideEffects: false };
  };
  const resolvePackage = async (
    context: Pick<Rollup.PluginContext, "resolve" | "environment">,
    source: string,
    importer: string | undefined,
    options: HookOptions,
  ) => {
    source = await lookup.withOwnerAlias(source, importer);
    for (const candidate of lookup.plan(source, importer, { probe: false })
      .candidates) {
      const resolved = await context.resolve(source, candidate.importer, {
        ...options,
        skipSelf: true,
      });
      if (!resolved) continue;
      const file = viteFile(resolved.id);
      if (!file) return resolved;
      if (!candidate.keeps(() => file)) continue;
      const confined = await lookup.resolveFile(file, source);
      return { ...resolved, id: confined + resolved.id.slice(file.length) };
    }
    return null;
  };
  const resolve = async (
    context: Pick<Rollup.PluginContext, "resolve" | "environment">,
    source: string,
    importer: string | undefined,
    options: HookOptions,
  ) => {
    const file = viteFile(source);
    if (
      file &&
      (importer === undefined || entries.has(importer)) &&
      paths.configuredFile(file)
    )
      return { id: await paths.resolve(file) };
    if (react.test(source)) {
      let selected = peers.get(source);
      if (!selected) {
        selected = resolvePackage(context, source, directoryAnchor, options);
        peers.set(source, selected);
      }
      const peer = await selected;
      if (!peer || peer.external)
        throw new Error(
          `browser compile cannot load ${source} as a React peer`,
        );
      return peer;
    }
    const handle = importer && entries.get(importer);
    const story = handle ? modules.stories.get(handle) : undefined;
    const resolved = await resolvePackage(
      context,
      source,
      story?.peer ?? importer,
      options,
    );
    const builtin = await node.resolve(context, source, importer, resolved);
    if (builtin) return builtin;
    if (!resolved || resolved.external) return resolved;
    const asset = viteAssetFile(resolved.id);
    if (asset)
      return materialize(asset, () => {
        const name = paths.name(asset);
        if (!modules.assets.has(name))
          throw new Error(`no server asset address for ${name}`);
        return `import { assetUrl } from ${JSON.stringify(access)}; export default assetUrl(${JSON.stringify(name)});`;
      });
    const stylesheet = viteFile(resolved.id);
    if (
      stylesheet &&
      viteStylesheet(stylesheet) &&
      !viteStylesheetValue(resolved.id)
    )
      return materialize(stylesheet, () => {
        if (
          !viteCssModule(stylesheet) ||
          !viteCssEnabled(paths.settings.loaders, stylesheet)
        )
          return "export default {};";
        const name = paths.name(stylesheet);
        const map = maps?.[name];
        if (!map) throw new Error(`no server CSS Module class map for ${name}`);
        return liveCssSource(map, named?.[name] ?? {});
      });
    return resolved;
  };
  return [
    {
      name: "mokly-live-modules",
      enforce: "pre",
      resolveId: {
        order: "pre",
        handler(source, importer, options) {
          source = viteId(source);
          if (!importer && entries.has(source)) return source;
          if (source === "@mokly/mokly") return authoringId;
          if (source === access) return clientId;
          if (source.startsWith("mokly:") || source.startsWith("mokly-live:"))
            this.error("Mokly's generation runtime is reserved");
          if (source.startsWith("\0") || importer === storybookMockRuntime)
            return;
          return resolve(this, source, importer, options);
        },
      },
      load: {
        order: "pre",
        async handler(id) {
          if (id === clientId) return modules.clientSource();
          if (id === authoringId)
            return `export {${authoringExports}} from ${JSON.stringify(access)};`;
          const replacement = values.get(id);
          if (replacement !== undefined) return replacement;
          const handle = entries.get(id);
          if (handle)
            return liveEntrySource(
              modules.stories,
              paths.sourceRoot,
              handle,
              access,
              renderer,
            );
          const file = viteFile(id);
          if (file) await paths.resolve(file);
        },
      },
    },
    {
      name: "mokly-live-source",
      enforce: "post",
      load: {
        order: "post",
        async handler(id) {
          const file = viteFile(id);
          if (file === id && rawModule.test(file))
            return Buffer.from(
              await sources.read(path.normalize(file)),
            ).toString("utf8");
        },
      },
      transform: {
        order: "post",
        handler(code, id) {
          const file = viteFile(id);
          if (!file || id !== file || !rawModule.test(file)) return;
          const bindings = modules.bindings.get(paths.name(file));
          if (!bindings) return;
          return `${code}
            import * as __moklyLiveExports from ${JSON.stringify(id)};
            import { bindLinks as __moklyBindLiveLinks } from ${JSON.stringify(access)};
            __moklyBindLiveLinks(() => __moklyLiveExports, ${JSON.stringify(Object.fromEntries(bindings))});`;
        },
      },
    },
  ];
}
