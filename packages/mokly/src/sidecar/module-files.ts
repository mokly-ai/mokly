import path from "node:path";

import type { Message, Metafile, Plugin } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { Module } from "../generated/sidecar/Module.js";

import type { ResolutionEvidence } from "./resolution-evidence.js";
import { bareSpecifier } from "./specifier.js";

type Input = Metafile["inputs"][string];
type Import = Input["imports"][number] & {
  /** The specifier as written, when the name of its module is not its file. */
  written?: string;
};

/** A metafile that names each module by its file. */
export interface FileMetafile {
  inputs: Record<string, Omit<Input, "imports"> & { imports: Import[] }>;
}

/** The start of the suffix that esbuild drops from a specifier without a file of the whole name. */
export function suffixStart(specifier: string): number {
  const start = specifier.search(/[?#]/);
  return start > 0 ? start : specifier.length;
}

/**
 * The file of a module. esbuild adds the suffix of the import to the name, and
 * the import attributes when they tell two modules apart. A loaded file whose
 * own name holds such a text keeps its name.
 */
export function moduleFile(
  name: string,
  loaded: Pick<ReadonlySet<string>, "has">,
): string {
  if (loaded.has(name)) return name;
  for (const { index } of name.matchAll(/[?#]| with \{/gu)) {
    const file = name.slice(0, index);
    if (loaded.has(file)) return file;
  }
  return name;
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

function nameLocations(
  message: Message,
  loaded: ReadonlyMap<string, Uint8Array>,
): void {
  for (const { location } of [message, ...message.notes])
    if (location) location.file = moduleFile(location.file, loaded);
}

/** Modules of one file become one input, because esbuild compiles each from the same bytes. */
function nameInputs(
  metafile: FileMetafile,
  loaded: ReadonlyMap<string, Uint8Array>,
): void {
  const files = new Map<string, string>();
  for (const name of Object.keys(metafile.inputs)) {
    const file = moduleFile(name, loaded);
    if (file !== name) files.set(name, file);
  }
  if (!files.size) return;
  const inputs: FileMetafile["inputs"] = {};
  for (const [name, input] of Object.entries(metafile.inputs)) {
    const file = files.get(name) ?? name;
    const imports = input.imports.map((edge) => fileImport(edge, files));
    const known = inputs[file]?.imports ?? [];
    const texts = new Set(known.map((edge) => JSON.stringify(edge)));
    inputs[file] = {
      ...input,
      imports: [
        ...known,
        ...imports.filter((edge) => !texts.has(JSON.stringify(edge))),
      ],
    };
  }
  metafile.inputs = inputs;
}

function fileImport(edge: Import, files: ReadonlyMap<string, string>): Import {
  const file = files.get(edge.path);
  if (file === undefined || edge.external) return edge;
  const written = edge.original;
  if (written === undefined) return { ...edge, path: file };
  const start = suffixStart(written);
  const dropped = edge.path.startsWith(written.slice(start), file.length);
  return {
    ...edge,
    path: file,
    original: dropped ? written.slice(0, start) : written,
    written,
  };
}
