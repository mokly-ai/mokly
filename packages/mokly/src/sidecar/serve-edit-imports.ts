import path from "node:path";

import type { Metafile, Plugin } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";

import { FolderOrder } from "./folder-order.js";
import type { ModulePaths } from "./module-paths.js";
import { absoluteSpecifierPattern, substitution } from "./path-pattern.js";
import { EVIDENCE_LIMIT } from "./physical-input-reader.js";
import { resolutionRequest } from "./resolution-request.js";
import { ServeEditConfigs } from "./serve-edit-configs.js";
import { serveEditLookups } from "./serve-edit-lookups.js";

/** Classify authored absolute imports without capturing mapped candidates on Serve edits. */
export class ServeEditImports {
  reusable = true;
  /** The recorded path of each lookup directory. */
  readonly listed = new Map<string, string>();
  private order: FolderOrder | undefined;
  private readonly configs: ServeEditConfigs;
  readonly plugin: Plugin;

  constructor(
    private readonly params: BundleParams,
    paths: ModulePaths,
    started: bigint,
  ) {
    const aliases = Object.entries(paths.settings.aliases).sort(
      ([a], [b]) => b.length - a.length,
    );
    const directory = path.resolve(
      params.sourceRoot,
      params.configurationDirectory,
    );
    // The base files are read before the compile, so a later edit ends the reuse.
    this.configs = new ServeEditConfigs(paths, directory, started);
    this.plugin = {
      name: "mokly-serve-edit-imports",
      setup: (build) => {
        build.onResolve({ filter: absoluteSpecifierPattern }, (args) => {
          if (!this.reusable || args.namespace !== "file") return;
          const request = resolutionRequest(
            args.path,
            args.resolveDir,
            aliases,
            directory,
          );
          if (request.kind !== "lookup" || !path.isAbsolute(request.name))
            return;
          const keys = this.configs
            .scope(request.directory)
            ?.flatMap((config) => config.pathKeys ?? []);
          this.reusable =
            keys !== undefined &&
            !keys.some(
              (pattern) =>
                pattern.includes("${configDir}") ||
                substitution(pattern, request.name) !== undefined,
            );
        });
      },
    };
  }

  record(metafile: Metafile, paths: ModulePaths): ReuseEvidence | undefined {
    if (!this.reusable) return undefined;
    this.order = new FolderOrder(paths);
    const evidence = serveEditLookups(
      metafile,
      paths,
      path.resolve(this.params.sourceRoot, this.params.configurationDirectory),
      this.order,
      this.configs,
    );
    return evidence && this.configs.marked(evidence);
  }

  /**
   * The recorded listings must still give each module that a folder selects.
   * A link target equal to its own path records a link that esbuild skips.
   */
  ordered(
    evidence: ReuseEvidence,
    listings: Readonly<Record<string, readonly string[]>>,
  ): ReuseEvidence | undefined {
    try {
      const skipped = this.order?.skippedLinks(
        (directory) => listings[this.listed.get(directory) ?? directory],
      );
      if (!skipped) return undefined;
      if (!skipped.size) return evidence;
      const inputs = { ...evidence.inputs };
      for (const file of skipped)
        inputs[file] ??= { kind: "link", target: file };
      const ordered = { ...evidence, inputs };
      return Buffer.byteLength(JSON.stringify(ordered)) <= EVIDENCE_LIMIT
        ? ordered
        : undefined;
    } catch {
      return undefined;
    }
  }
}
