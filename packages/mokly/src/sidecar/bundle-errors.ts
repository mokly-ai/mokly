import path from "node:path";

import type { Message } from "esbuild";

import { SidecarError, detail } from "./errors.js";
import { failedLookups } from "./failed-lookups.js";
import { pathState } from "./file-states.js";
import type { ModulePaths } from "./module-paths.js";
import { logical } from "./path-scope.js";
import { authoredColumn, type Edit } from "./story-body-edits.js";

/** A synthetic wrapper's authored caller and wrapped library file. */
export interface VirtualOrigin {
  importer: string;
  wrapped: string;
}

/** What a failed compile knows about the files that its messages name. */
export interface BundleSources {
  origins: Map<string, VirtualOrigin>;
  sources?: ModulePaths;
  edits: Map<string, readonly Edit[]>;
  reads: ReadonlyMap<string, Uint8Array>;
}

/** The failure of a compile, with the files whose change can repair it. */
export function bundleFailure(
  error: unknown,
  root: string,
  files: BundleSources,
  states: ReadonlyMap<string, string>,
): SidecarError {
  const failure = new SidecarError(
    "bundle-failed",
    bundleDetail(error, root, files),
  );
  if (files.sources)
    failure.lookups = failedLookups(
      files.sources,
      new Map(
        [...files.reads.keys()].map((file) => [
          file,
          states.get(file) ?? pathState(file),
        ]),
      ),
    );
  return failure;
}

/** Present esbuild's structured messages without its count and plugin framing. */
export function bundleDetail(
  error: unknown,
  root: string,
  files: BundleSources,
): string {
  if (
    !error ||
    typeof error !== "object" ||
    !("errors" in error) ||
    !Array.isArray(error.errors)
  )
    return detail(error);
  const messages = error.errors as Message[];
  if (!messages.length) return detail(error);
  return messages
    .flatMap((message) => [
      diagnostic(message, root, files),
      ...message.notes.map((note) => diagnostic(note, root, files)),
    ])
    .join("\n");
}

function diagnostic(
  message: Pick<Message, "text" | "location">,
  root: string,
  { origins, sources, edits, reads }: BundleSources,
): string {
  let text = message.text;
  for (const [virtual, origin] of origins)
    text = text.replaceAll(virtual, sourceName(origin.wrapped, root, sources));
  if (!message.location) return text;
  const { file, line, column } = message.location;
  const origin = origins.get(file);
  if (origin) return `${sourceName(origin.importer, root, sources)}: ${text}`;
  const name = sourceName(file, root, sources);
  const applied = edits.get(file);
  const source = applied && reads.get(file);
  const authored = source
    ? authoredColumn(Buffer.from(source).toString(), applied, line, column)
    : column;
  return `${name}:${line}:${authored + 1}: ${text}`;
}

function sourceName(file: string, root: string, sources?: ModulePaths): string {
  if (!path.isAbsolute(file)) return file;
  if (!sources) return logical(root, file);
  try {
    return sources.name(file);
  } catch {
    return path.basename(file);
  }
}
