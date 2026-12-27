import { createHash } from "node:crypto";

import type { DevEnvironment } from "vite";

import { invalidateViteModule } from "./vite-invalidation.js";
import { currentViteReportDigest } from "./vite-plugin-inputs.js";

/** The files that Vite read into each stylesheet value, while Vite can reuse its text. */
export class ViteStylesheetValues {
  private readonly reads = new Map<string, Map<string, string>>();

  record(
    id: string,
    reads: Iterable<string>,
    files: ReadonlyMap<string, Uint8Array>,
  ): void {
    this.reads.set(
      id,
      new Map(
        [...reads].map((file) => [
          file,
          createHash("sha256").update(files.get(file)!).digest("hex"),
        ]),
      ),
    );
  }

  /** The files that the value of `id` holds, apart from its own file. */
  files(id: string): string[] {
    return [...(this.reads.get(id)?.keys() ?? [])];
  }

  /** Transform a value again when a file that it holds changed. */
  async refresh({ moduleGraph }: DevEnvironment): Promise<void> {
    for (const [id, reads] of this.reads) {
      const module = moduleGraph.getModuleById(id);
      if (!module) continue;
      for (const [file, digest] of reads) {
        if ((await currentViteReportDigest(file)) === digest) continue;
        invalidateViteModule(moduleGraph, module);
        break;
      }
    }
  }
}

/** The text of the module that Vite makes from an inline stylesheet. */
export function inlineText(code: string): string {
  const module = code.trim();
  const start = "export default ";
  const end = module.endsWith(";") ? -1 : undefined;
  let text: unknown;
  try {
    if (module.startsWith(start))
      text = JSON.parse(module.slice(start.length, end));
  } catch {
    // The text of a module that holds other code is no JSON.
  }
  if (typeof text !== "string")
    throw new Error("Vite did not return an inline stylesheet");
  return text;
}
