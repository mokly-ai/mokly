import type { Plugin } from "vite";

import { declaringExports, forwarding } from "./vite-declaring-exports.js";
import type { ViteInputs } from "./vite-plugin.js";
import { inlineText } from "./vite-stylesheet-values.js";
import { viteFile } from "./vite-urls.js";

/** The exports that the compiled code of a module binds itself. */
export interface CompiledExports {
  names: readonly string[];
  /** The code re-exports a value, or the parser does not read it. */
  partial: boolean;
}

/** The exports of each module of a setup, while Vite can reuse its transform. */
export class ViteCompiledExports {
  private readonly modules = new Map<string, CompiledExports>();

  get(id: string): CompiledExports | undefined {
    return this.modules.get(id);
  }

  /** Read each module after every other transform, as the last plugin of the setup. */
  plugin(current: () => ViteInputs): Plugin {
    const { modules } = this;
    return {
      name: "mokly-exports",
      enforce: "post",
      transform: {
        order: "post",
        async handler(code, id) {
          if (this.environment.name !== "ssr" || id.startsWith("\0mokly-"))
            return;
          const file = viteFile(id);
          // A recipe names a module by its real file.
          const real = file && (await current().paths.resolve(file));
          const module =
            real && id.startsWith(file) ? real + id.slice(file.length) : id;
          modules.set(module, compiledExports(module, code));
        },
      },
    };
  }
}

function compiledExports(id: string, code: string): CompiledExports {
  // Vite gives the data of a JSON file as an export for each of its fields.
  if (id.endsWith(".json") || exportsText(code))
    return { names: [], partial: false };
  try {
    const names = declaringExports(code, "javascript");
    return {
      names: names.filter((name) => name !== forwarding),
      partial: names.includes(forwarding),
    };
  } catch {
    return { names: [], partial: true };
  }
}

/** Whether a module only exports a text, such as the URL or the bytes of a file. */
function exportsText(code: string): boolean {
  if (!code.startsWith('export default "')) return false;
  try {
    inlineText(code);
    return true;
  } catch {
    return false;
  }
}
