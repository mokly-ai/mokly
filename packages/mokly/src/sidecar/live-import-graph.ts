import type { BuildResult, Message } from "esbuild";

import { nodeImportDiagnostic } from "./browser-resolution.js";
import { bundleDetail } from "./bundle-errors.js";
import type { BundleSources } from "./bundle-errors.js";
import { liveEntry } from "./live-modules.js";

function nodeImport(message: Message) {
  const detail: unknown = message.detail;
  if (
    detail &&
    typeof detail === "object" &&
    "kind" in detail &&
    detail.kind === nodeImportDiagnostic &&
    "importer" in detail &&
    typeof detail.importer === "string"
  ) {
    return { file: message.location?.file || detail.importer, message };
  }
}

export function unavailableViews(
  result: BuildResult<{ metafile: true }>,
  handles: readonly string[],
  root: string,
  files: BundleSources,
): Map<string, string> {
  const sites = result.warnings.flatMap((message) => nodeImport(message) ?? []);
  const unavailable = new Map<string, string>();
  if (!sites.length) return unavailable;
  const parents = new Map<string, Set<string>>();
  for (const [importer, { imports }] of Object.entries(
    result.metafile.inputs,
  )) {
    for (const edge of imports) {
      if (edge.external) continue;
      const ancestors = parents.get(edge.path) ?? new Set<string>();
      ancestors.add(importer);
      parents.set(edge.path, ancestors);
    }
  }
  const blocked = new Map<string, string>();
  const diagnostics = sites.map(({ file, message }) => ({
    file,
    text: bundleDetail({ errors: [message] }, root, files),
  }));
  diagnostics.sort((a, b) => (a.text < b.text ? -1 : a.text > b.text ? 1 : 0));
  for (const { file, text } of diagnostics) {
    const pending = [file];
    while (pending.length) {
      const current = pending.pop()!;
      if (blocked.has(current)) continue;
      blocked.set(current, text);
      for (const parent of parents.get(current) ?? []) pending.push(parent);
    }
  }
  for (const [index, handle] of handles.entries()) {
    const diagnostic = blocked.get(liveEntry(index));
    if (diagnostic !== undefined) unavailable.set(handle, diagnostic);
  }
  if (!unavailable.size)
    throw new Error("browser compile has an unowned Node import");
  return unavailable;
}
