import type { Plugin, ResolvedConfig } from "vite";

import type { ViteCssResult } from "../generated/sidecar/ViteCssResult.js";

import { metadataDigest } from "./file-digests.js";
import type { LayoutFact } from "./layout-facts.js";
import { metadataPath, skippedDigest } from "./resolution-inputs.js";
import type { LookupRecord } from "./resolution-lookups.js";
import { viteCssPath, ViteCssUrls } from "./vite-css-paths.js";
import { recordViteInput } from "./vite-inputs.js";
import { invalidateViteModule } from "./vite-invalidation.js";
import { recordLateInputs } from "./vite-late-inputs.js";
import { shareLateLoads } from "./vite-late-loads.js";
import { endStates, settleLayouts } from "./vite-layout-inputs.js";
import { settleDirectories } from "./vite-lookup-listings.js";
import { viteMetadata } from "./vite-metadata.js";
import { recordNestedInputs } from "./vite-nested-inputs.js";
import type { CheckedSetup } from "./vite-nested-inputs.js";
import { keepViteLookups } from "./vite-owner-aliases.js";
import { keepViteReports } from "./vite-plugin-inputs.js";
import type { ViteInputs } from "./vite-plugin.js";
import { limitedPlaces } from "./template-evidence.js";
import type { RequestWrites } from "./vite-request-writes.js";
import { excludeRebuildFiles } from "./vite-setup.js";
import { inlineText, ViteStylesheetValues } from "./vite-stylesheet-values.js";
import { viteFile } from "./vite-urls.js";
import { writtenInputs } from "./vite-written-inputs.js";

export interface ViteStylesheetSnapshot {
  file: string;
  digest: string;
  dependencies: Map<string, string | null>;
  ownerAliasManifests: ReadonlyMap<string, string | null>;
  layouts: ReadonlyMap<string, LayoutFact>;
}

class InlineStylesheet {
  readonly file: string;
  readonly id: string;
  readonly urls: ViteCssUrls;
  readonly imports = new Map<string, string>();
  /** The stylesheets that Vite reports without a lookup, such as a public file. */
  readonly reported = new Set<string>();
  bindings: Pick<ViteCssResult, "classMap" | "namedExports"> = {
    classMap: {},
    namedExports: {},
  };
  text: string | undefined;

  constructor(
    file: string,
    config: ResolvedConfig,
    private readonly input: ViteInputs,
    stylesheet: string,
    /** The lookups of its imports, for the module that keeps the text. */
    readonly lookups: LookupRecord,
  ) {
    this.file = viteCssPath(file);
    this.id = `${this.file}?inline`;
    this.urls = new ViteCssUrls(config, input.paths, stylesheet);
  }

  async read(id: string, importer?: string): Promise<void> {
    const file = viteFile(id);
    if (!file || viteCssPath(file) === this.file) return;
    await recordViteInput(this.input, file);
    this.imports.set(file, viteFile(importer ?? "") ?? this.file);
  }
}

/** Only the current inline request can use the native stylesheet hooks. */
export class ViteCssTransform {
  active: InlineStylesheet | undefined;
  readonly values = new ViteStylesheetValues();
  /** The stylesheet whose native transform runs now, for its lookups. */
  current: InlineStylesheet | undefined;
  nativeCallbacks = false;
  /** A lookup found a public file that is newer than the list of the setup. */
  stalePublicFiles = false;
  private turn: Promise<unknown> = Promise.resolve();

  /**
   * Run one native transform at a time, because the callbacks of the
   * lightningcss transformer keep no async context that names their stylesheet.
   */
  exclusive<T>(
    stylesheet: InlineStylesheet | undefined,
    transform: () => Promise<T>,
  ): Promise<T> {
    const run = this.nativeCallbacks ? shareLateLoads(transform) : transform;
    const turn = this.turn.then(async () => {
      this.current = stylesheet;
      try {
        return await run();
      } finally {
        this.current = undefined;
      }
    });
    this.turn = turn.catch(() => undefined);
    return turn;
  }

  /** Run Vite's transform of a stylesheet that a module imports for its text. */
  async runValue<T>(
    id: string,
    config: ResolvedConfig,
    input: ViteInputs,
    lookups: LookupRecord,
    transform: (stylesheet: InlineStylesheet) => Promise<T>,
  ): Promise<T> {
    const file = await input.paths.resolve(viteFile(id)!);
    const stylesheet = new InlineStylesheet(
      file,
      config,
      input,
      input.paths.name(file),
      lookups,
    );
    const result = await this.exclusive(stylesheet, () =>
      transform(stylesheet),
    );
    const reads = new Set<string>();
    for (const read of stylesheet.imports.keys())
      reads.add(await input.paths.resolve(read));
    for (const read of stylesheet.reported) {
      // The plugin reports own the diagnostic of a file outside the roots.
      const confined = await input.paths.resolve(read).catch(() => undefined);
      if (confined !== undefined) reads.add(confined);
    }
    reads.delete(file);
    for (const read of reads)
      if (!input.files.has(read)) await recordViteInput(input, read);
    this.values.record(id, reads, input.files);
    return result;
  }

  forId(id: string): InlineStylesheet | undefined {
    const active = this.active;
    if (!active || !id.endsWith("?inline")) return;
    const file = viteFile(id);
    if (file && viteCssPath(file) === active.file) return active;
  }

  capture(): Plugin {
    return {
      name: "mokly-inline-css",
      enforce: "post",
      transform: {
        order: "post",
        handler: (code, id) => {
          const active = this.forId(id);
          if (active) active.text = inlineText(code);
        },
      },
    };
  }

  async run(
    setup: CheckedSetup,
    input: ViteInputs,
    stylesheet: string,
    physical: string,
    writes: RequestWrites | undefined,
  ): Promise<{ result: ViteCssResult; snapshot: ViteStylesheetSnapshot }> {
    const { server } = setup;
    const file = await input.paths.resolve(physical);
    const active = new InlineStylesheet(
      file,
      server.config,
      input,
      stylesheet,
      input.paths.lookups,
    );
    this.active = active;
    try {
      await recordViteInput(input, file);
      const environment = server.environments.ssr!;
      const graph = environment.moduleGraph;
      const prior = graph.getModuleById(active.id);
      if (prior) graph.invalidateModule(prior);
      try {
        await environment.transformRequest(`/@fs/${active.id}`);
      } catch (error) {
        keepViteReports(setup.pluginReports, input, environment, active.id);
        throw error;
      }
      const dependencies: ViteCssResult["dependencies"] = {};
      const importedBy: ViteCssResult["importedBy"] = {};
      const reported = new Set<string>();
      const dependencyDigests = new Map<string, string | null>();
      const pluginReports = setup.pluginReports.forModule(
        environment,
        active.id,
      );
      for (const lookups of setup.pluginReports.lookups(environment, active.id))
        keepViteLookups(input.paths, lookups);
      const inputs = new Set([
        ...pluginReports.keys(),
        ...active.imports.keys(),
      ]);
      for (const dependency of [...inputs].sort()) {
        if (active.urls.owns(dependency)) continue;
        const report = pluginReports.get(dependency);
        const file =
          report === undefined
            ? await metadataPath(input.paths, dependency)
            : dependency;
        const digest =
          report === undefined
            ? await metadataDigest(file, {}, input.files.get(file))
            : report;
        const name = input.paths.name(file);
        dependencies[name] = digest;
        const importer = active.imports.get(dependency);
        if (report !== undefined) reported.add(name);
        else if (importer) importedBy[name] = input.paths.name(importer);
        dependencyDigests.set(file, digest);
      }
      for (const name of reported) delete importedBy[name];
      excludeRebuildFiles(
        setup,
        new Set([stylesheet, ...Object.keys(dependencies)]),
      );
      const importLinks = [...input.paths.lookups.links]
        .filter(([, file]) => dependencyDigests.has(file))
        .map(([link]) => input.paths.name(link))
        .sort();
      const nested = await recordNestedInputs(
        setup,
        input,
        active.id,
        dependencyDigests,
        writes,
      );
      const metadata = await viteMetadata(
        input,
        setup.state,
        new Set([file, ...inputs, ...nested.rewritten]),
      );
      const ownDigest = await metadataDigest(file, {}, input.files.get(file));
      if (!ownDigest || active.text === undefined)
        throw new Error("Vite did not return an inline stylesheet");
      for (const [name, digest] of Object.entries(metadata.inputs)) {
        const { vacancies, limited, loads } = input.paths.lookups;
        const unchecked = [vacancies, limited, loads, setup.state.resolved];
        if (unchecked.some((files) => files.has(name))) continue;
        // An install that ends now starts a rebuild. It is no reason to fail.
        if (input.install.files.has(name)) continue;
        if (nested.replaced.has(name) || nested.rewritten.has(name)) continue;
        if ((await skippedDigest(input.paths, name)) !== digest)
          throw new Error(
            `${input.paths.metadataName(name)} changed during Vite compilation`,
          );
      }
      const settled = await settleDirectories([metadata], writes);
      const { entries, changed } = settled;
      // The core can replace the entries of a directory that stylesheets share.
      for (const winner of settled.winners)
        metadata.metadataInputs[input.paths.metadataName(winner)] = null;
      const changedLayouts = settleLayouts([metadata]);
      const uses = [...dependencyDigests, ...Object.entries(metadata.inputs)];
      return {
        snapshot: {
          file,
          digest: ownDigest,
          dependencies: dependencyDigests,
          ownerAliasManifests: input.paths.lookups.manifests,
          layouts: input.paths.lookups.layouts,
        },
        result: {
          text: active.text,
          ...active.bindings,
          sourceDigest: ownDigest,
          dependencies,
          importedBy,
          ...(importLinks.length && { importLinks }),
          metadataInputs: metadata.metadataInputs,
          ...limitedPlaces(input.paths),
          ...recordLateInputs(metadata, metadata.inputs),
          ...(await writtenInputs(input.paths, uses)),
          ...(changedLayouts.length && {
            changedLayouts: endStates(changedLayouts),
          }),
          ...(Object.keys(changed).length && { changedDirectories: changed }),
          metadataDirectories: Object.fromEntries(
            [...metadata.lookups].map((directory) => [
              input.paths.metadataName(directory),
              [...entries.get(directory)!.files],
            ]),
          ),
          envInputs: setup.state.envInputs,
        },
      };
    } finally {
      this.active = undefined;
      const graph = server.environments.ssr!.moduleGraph;
      const delivered = graph.getModuleById(active.id);
      // A module can import the same id with `?inline`, for Vite's own text.
      if (delivered) invalidateViteModule(graph, delivered);
    }
  }
}
