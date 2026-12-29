import path from "node:path";

import type { Message, Metafile, Plugin, PluginBuild } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { Module } from "../generated/sidecar/Module.js";

import type { BaseCopies } from "./base-copies.js";
import type { ResolutionEvidence } from "./resolution-evidence.js";
import { bareSpecifier, suffixStart, withoutSuffix } from "./specifier.js";

/** The loaded files, and the paths at which esbuild found a copy of this side. */
interface LoadedFiles {
  files: ReadonlyMap<string, Uint8Array>;
  copies: BaseCopies;
}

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
  inputs: LoadedFiles,
  evidence: ResolutionEvidence | undefined,
  aliases: Readonly<Record<string, string>>,
): Plugin {
  return {
    name: "mokly-module-files",
    setup(build) {
      if (evidence) recordFiles(evidence, aliases).setup(build);
      sharePeers(build);
      build.onEnd(({ metafile, errors, warnings }) => {
        if (metafile) nameInputs(metafile, inputs);
        for (const message of [...errors, ...warnings])
          nameLocations(message, inputs);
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

/** Any path at which esbuild loaded a file. */
function loadedPaths({ files, copies }: LoadedFiles) {
  return { has: (name: string) => files.has(name) || copies.has(name) };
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

function nameLocations(message: Message, inputs: LoadedFiles): void {
  const loaded = loadedPaths(inputs);
  for (const { location } of [message, ...message.notes])
    if (location) {
      const file = moduleFile(location.file, loaded);
      location.file = inputs.copies.get(file) ?? file;
    }
}

/**
 * Modules of one file become one input, because esbuild compiles each from the same bytes.
 * Without an edge, such as for a template import, only the name of a module gives its file.
 */
function nameInputs(metafile: FileMetafile, inputs: LoadedFiles): void {
  const loaded = loadedPaths(inputs);
  const files = new Map<string, Set<string>>();
  for (const input of Object.values(metafile.inputs))
    input.imports = input.imports.map((edge) => {
      const found = fileImport(edge, loaded);
      const copy = inputs.copies.get(found.path);
      const named = copy === undefined ? found : { ...found, path: copy };
      if (named !== edge)
        files.set(
          edge.path,
          (files.get(edge.path) ?? new Set()).add(named.path),
        );
      return named;
    });
  for (const name of Object.keys(metafile.inputs)) {
    const found = moduleFile(name, loaded);
    const file = inputs.copies.get(found) ?? found;
    if (file !== name && !files.has(name)) files.set(name, new Set([file]));
  }
  if (!files.size) return;
  const merged: FileMetafile["inputs"] = {};
  for (const [name, input] of Object.entries(metafile.inputs))
    for (const file of files.get(name) ?? [name]) {
      const known = merged[file]?.imports ?? [];
      const texts = new Set(known.map((edge) => JSON.stringify(edge)));
      const added = input.imports.filter(
        (edge) => !texts.has(JSON.stringify(edge)),
      );
      merged[file] = { ...input, imports: [...known, ...added] };
    }
  metafile.inputs = merged;
}

/** Lead an import to its file. The specifier gives the exact suffix that esbuild dropped. */
function fileImport(
  edge: Import,
  loaded: Pick<ReadonlySet<string>, "has">,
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
