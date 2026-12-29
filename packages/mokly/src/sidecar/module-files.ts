import path from "node:path";

import type { Message, Metafile, Plugin, PluginBuild } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { Module } from "../generated/sidecar/Module.js";

import type { ResolutionEvidence } from "./resolution-evidence.js";
import { bareSpecifier, suffixStart, withoutSuffix } from "./specifier.js";

type Input = Metafile["inputs"][string];
type Import = Input["imports"][number] & {
  /** The specifier as written, when the name of its module is not its file. */
  written?: string;
};

/** A metafile that names each module by its file. */
export interface FileMetafile extends Omit<Metafile, "inputs"> {
  inputs: Record<string, Omit<Input, "imports"> & { imports: Import[] }>;
}

/**
 * The file of a module without its import. esbuild adds the suffix of the import
 * to the name, and the import attributes when they tell two modules apart. The
 * longest name of a loaded file wins, because a file name can hold such a text.
 */
export function moduleFile(
  name: string,
  loaded: Pick<ReadonlySet<string>, "has">,
): string {
  if (loaded.has(name)) return name;
  const ends = [...name.matchAll(/[?#]| with \{/gu)].map(({ index }) => index);
  const end = ends.findLast((index) => loaded.has(name.slice(0, index)));
  return name.slice(0, end);
}

/** Lead the modules, the imports, and the messages of a compile to the loaded files. */
export function moduleFiles(
  loaded: ReadonlyMap<string, Uint8Array>,
  evidence: ResolutionEvidence | undefined,
  aliases: Readonly<Record<string, string>>,
): Plugin {
  return {
    name: "mokly-module-files",
    setup(build) {
      if (evidence) recordFiles(evidence, aliases).setup(build);
      sharePeers(build);
      build.onEnd(({ metafile, errors, warnings }) => {
        if (metafile) nameInputs(metafile, loaded);
        for (const message of [...errors, ...warnings])
          nameLocations(message, loaded);
      });
    },
  };
}

/** The file of a compiled JSX call site, which names its module from `directory`. */
export function callSiteFiles(
  params: Pick<BundleParams, "sourceRoot" | "configurationDirectory">,
  modules: readonly Module[],
): (fileName: string) => string {
  const { sourceRoot, configurationDirectory } = params;
  const directory = path.resolve(sourceRoot, configurationDirectory);
  let files: ReadonlySet<string> | undefined;
  return (fileName) =>
    moduleFile(
      fileName,
      (files ??= new Set(
        modules.map((module) =>
          path
            .relative(directory, path.resolve(sourceRoot, module.path))
            .replaceAll(path.sep, "/"),
        ),
      )),
    );
}

/** Capture the second lookup of a suffixed import, after the capture of its whole name. */
function recordFiles(
  evidence: ResolutionEvidence,
  aliases: Readonly<Record<string, string>>,
): Pick<Plugin, "setup"> {
  return {
    setup(build) {
      // esbuild drops the suffix of an alias target only after the substitution.
      if (
        Object.values(aliases).some((name) => suffixStart(name) < name.length)
      )
        evidence.physical.complete = false;
      build.onResolve({ filter: /.[?#]/ }, async (args) => {
        const { physical } = evidence;
        if (
          !physical.complete ||
          (!bareSpecifier(args.path) &&
            physical.canonicalFile(
              path.resolve(args.resolveDir, args.path),
              false,
            ) !== undefined)
        )
          return;
        const name = args.path.slice(0, suffixStart(args.path));
        // esbuild substitutes no alias after it dropped the suffix.
        if (Object.hasOwn(aliases, name)) physical.complete = false;
        else await evidence.record(name, args.resolveDir, args.kind);
      });
    },
  };
}

/** A React peer with a dropped suffix stays the one runtime of the renderer. */
function sharePeers(build: PluginBuild): void {
  const filter = /^react(?:-dom)?(?:\/[^?#]*)?[?#]/;
  build.onResolve({ filter }, async ({ path: name, ...args }) => {
    if (args.pluginData !== undefined) return;
    const { importer, kind, namespace, resolveDir } = args;
    const lookup = { importer, kind, namespace, resolveDir };
    const whole = await build.resolve(name, {
      ...lookup,
      pluginData: "consumer-peer",
    });
    if (!whole.errors.length && !whole.suffix) return;
    const { errors, external, path } = await build.resolve(
      name.slice(0, suffixStart(name)),
      lookup,
    );
    return errors.length ? { errors } : { external, path };
  });
}

function nameLocations(
  message: Message,
  loaded: ReadonlyMap<string, Uint8Array>,
): void {
  for (const { location } of [message, ...message.notes])
    if (location) location.file = moduleFile(location.file, loaded);
}

/**
 * Modules of one file become one input, because esbuild compiles each from the same bytes.
 * Without an edge, such as for a template import, only the name of a module gives its file.
 */
function nameInputs(
  metafile: FileMetafile,
  loaded: ReadonlyMap<string, Uint8Array>,
): void {
  const files = new Map<string, Set<string>>();
  for (const input of Object.values(metafile.inputs))
    input.imports = input.imports.map((edge) => {
      const named = fileImport(edge, loaded);
      if (named !== edge)
        files.set(
          edge.path,
          (files.get(edge.path) ?? new Set()).add(named.path),
        );
      return named;
    });
  for (const name of Object.keys(metafile.inputs)) {
    const file = moduleFile(name, loaded);
    if (file !== name && !files.has(name)) files.set(name, new Set([file]));
  }
  if (!files.size) return;
  const inputs: FileMetafile["inputs"] = {};
  for (const [name, input] of Object.entries(metafile.inputs))
    for (const file of files.get(name) ?? [name]) {
      const known = inputs[file]?.imports ?? [];
      const texts = new Set(known.map((edge) => JSON.stringify(edge)));
      const added = input.imports.filter(
        (edge) => !texts.has(JSON.stringify(edge)),
      );
      inputs[file] = { ...input, imports: [...known, ...added] };
    }
  metafile.inputs = inputs;
}

/** Lead an import to its file. The specifier gives the exact suffix that esbuild dropped. */
function fileImport(
  edge: Import,
  loaded: ReadonlyMap<string, Uint8Array>,
): Import {
  if (edge.external || loaded.has(edge.path)) return edge;
  const written = edge.original ?? "";
  const suffix = written.slice(suffixStart(written));
  const name = edge.path.replace(/ with \{.*\}$/su, "");
  const file = withoutSuffix(name, suffix);
  if (file !== name && loaded.has(file))
    return {
      ...edge,
      path: file,
      original: withoutSuffix(written, suffix),
      written,
    };
  const found = moduleFile(edge.path, loaded);
  return found === edge.path ? edge : { ...edge, path: found, written };
}
