import { jsxModuleSource, jsxRuntimeMode } from "./jsx-module-source.js";
import type { ViteInputs } from "./vite-plugin.js";
import { viteFile } from "./vite-urls.js";

const prefix = "\0mokly-jsx-source:";

export class ViteJsxSources {
  private readonly sources = new Map<
    string,
    {
      original: string;
      mode: NonNullable<ReturnType<typeof jsxRuntimeMode>>;
    }
  >();

  /** The repository modules whose current source `transformViteSource` edited. */
  readonly edited = new Set<string>();

  has(id: string): boolean {
    return this.sources.has(id);
  }

  wrap(
    { paths, compile }: ViteInputs,
    source: string,
    original: string,
    importer: string | undefined,
    file: string,
  ): string | undefined {
    if (source.startsWith("react/")) return;
    const mode = jsxRuntimeMode(source);
    const caller = importer && viteFile(importer);
    if (
      !mode ||
      !caller ||
      !(compile.storyUses || this.edited.has(caller)) ||
      !paths.repositoryOwned(caller) ||
      paths.repositoryOwned(file)
    )
      return;
    const id = `${prefix}${mode}:${Buffer.from(original).toString("base64url")}`;
    this.sources.set(id, { original, mode });
    return id;
  }

  source(
    { params, paths, compile }: ViteInputs,
    id: string,
  ): string | undefined {
    const source = this.sources.get(id);
    if (!source) return;
    return jsxModuleSource(
      paths.sourceRoot,
      params.configurationDirectory,
      compile.storyUses ? "stories" : "repository",
      source.mode,
      source.original,
    );
  }
}
