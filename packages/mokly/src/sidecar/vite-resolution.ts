import { realpathSync } from "node:fs";
import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";

import type { Alias, DevEnvironment } from "vite";

import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { canonicalCandidate } from "./resolution-inputs.js";
import type { CanonicalCandidate } from "./resolution-inputs.js";
import { LookupRecord, recordLookups } from "./resolution-lookups.js";
import { bareSpecifier } from "./specifier.js";
import { ViteConfiguredTargets } from "./vite-configured-targets.js";
import { existingFile } from "./vite-hook-answers.js";
import {
  viteExistingImporter,
  viteMissingImport,
  viteMissingModule,
} from "./vite-lookup-paths.js";
import { missingTarget, recordMissingVitePath } from "./vite-missing-paths.js";
import type { VitePathOptions } from "./vite-missing-paths.js";
import { loaderQuery } from "./vite-node-files.js";
import type { ViteOwnerAliases } from "./vite-owner-aliases.js";
import { recordViteImport, viteImportState } from "./vite-package-copies.js";
import { VitePackageFiles } from "./vite-package-files.js";
import type { ViteApi } from "./vite-peers.js";
import {
  keepsResult,
  reachedName,
  SearchFailures,
  viteContainerResolver,
  viteRootedFetch,
} from "./vite-resolve-dispatch.js";
import type { ViteResolution, ViteResolve } from "./vite-resolve-dispatch.js";
import { recordNodeEntry, viteSearchPlan } from "./vite-search-plan.js";
import { viteFile, viteId } from "./vite-urls.js";
import { setupFile } from "./working-tree-files.js";

/** The setup, modules, peers, and native packages share one lookup policy. */
export class ViteLookup {
  private alias: (
    source: string,
    importer?: string,
  ) => Promise<string | undefined> = async () => undefined;
  private module: ViteResolve = async () => null;
  private inline: ViteResolve = async () => null;
  private fetch: ReturnType<typeof viteRootedFetch> | undefined;
  aliases: readonly Alias[] = [];
  root = "";
  dedupe: readonly string[] = [];
  pathOptions: VitePathOptions = {};
  ownerAliases: ViteOwnerAliases | undefined;
  /** The lookups of the config modules, which Node keeps for later requests. */
  setupLookups = new LookupRecord();
  mockPackages: ReadonlySet<string> = new Set();
  mockFiles: ReadonlySet<string> = new Set();
  readonly configuredTargets = new ViteConfiguredTargets();
  readonly packageFiles = new VitePackageFiles();

  constructor(
    public paths: ModulePaths,
    readonly directory: string,
  ) {}

  bind(vite: ViteApi, environment: DevEnvironment): void {
    const config = {
      ...environment.getTopLevelConfig(),
      ...environment.config,
    };
    const alias = vite.createIdResolver(config);
    this.aliases = config.resolve.alias;
    this.root = config.root;
    this.dedupe = config.resolve.dedupe;
    this.pathOptions = config.resolve;
    this.alias = (source, importer) =>
      alias(environment, source, importer, true);
    this.module = viteContainerResolver(environment);
    const inline = vite.createIdResolver(config, {
      external: [],
      noExternal: true,
    });
    this.inline = async ({ source, candidate }) => {
      const id = await inline(environment, source, candidate);
      return id ? { id, external: false } : null;
    };
    this.fetch = viteRootedFetch(environment, this.packageFiles);
  }

  resolve(
    source: string,
    importer?: string,
    inline?: boolean,
  ): Promise<ViteResolution | null> {
    return this.resolveWith(source, importer, this.module, inline);
  }

  resolveFromHook(
    source: string,
    importer: string | undefined,
    dispatch: ViteResolve,
  ): Promise<ViteResolution | null> {
    return this.resolveWith(source, importer, dispatch);
  }

  private async resolveWith(
    source: string,
    importer: string | undefined,
    dispatch: ViteResolve,
    inline = this.mockPackages.has(source),
  ): Promise<ViteResolution | null> {
    const selectedSource = await this.withOwnerAlias(source, importer);
    const target = await this.aliased(selectedSource, importer);
    const plan = this.plan(target, importer);
    const { from } = plan;
    const state = await viteImportState(this, plan, target, this.pathOptions);
    const failures = new SearchFailures();
    for (const { importer: candidate, keeps } of plan.candidates) {
      const request = { source: selectedSource, target, candidate, importer };
      let resolved = await dispatch(request).catch(failures.hold);
      if (inline && resolved?.external)
        resolved = viteFile(resolved.id)
          ? { ...resolved, external: false }
          : ((await this.inline(request)) ?? resolved);
      if (resolved?.external && !viteFile(resolved.id)) {
        const physical = await this.nodeEntry(source, importer);
        if (!physical) continue;
        resolved = { ...resolved, id: physical.resolved.id };
      }
      if (!resolved || resolved.meta?.["vite:alias"]?.noResolved) continue;
      const file = viteFile(resolved.id);
      const selected = file && (await canonicalCandidate(file));
      if (file && selected) {
        const kept = await keepsResult(request, keeps, selected, this.inline);
        if (failures.refuses(!kept)) continue;
        await recordViteImport(this, plan, target, file, state);
        const confined = await this.resolveFile(
          file,
          target,
          selected,
          importer,
        ).catch(missingTarget(this, file, from, this.pathOptions));
        if (confined !== file)
          resolved = {
            ...resolved,
            id: confined + (resolved.id.match(/[?#].*$/)?.[0] ?? ""),
          };
        if (resolved.external && this.mockFiles.has(confined))
          resolved = { ...resolved, external: false };
      }
      const reached = reachedName(request);
      return { resolved, importer: candidate, source: target, reached };
    }
    failures.end();
    recordMissingVitePath(this, target, from, this.pathOptions);
    return null;
  }

  plan(
    source: string,
    importer?: string,
    options?: Parameters<typeof viteSearchPlan>[3],
  ) {
    return viteSearchPlan(this, source, importer, options);
  }

  async aliased(source: string, importer?: string): Promise<string> {
    return (await this.alias(source, importer)) ?? source;
  }

  async withOwnerAlias(source: string, importer?: string): Promise<string> {
    return (await this.ownerAliases?.resolve(this, source, importer)) ?? source;
  }

  resolveFile(
    file: string,
    specifier: string,
    selected?: CanonicalCandidate,
    importer?: string,
  ): Promise<string> {
    return this.paths.resolve(file, specifier, undefined, {
      mappedTargetHint: true,
      ...(selected && { selected }),
      ...(importer !== undefined && {
        workspaceTarget: (target, configured) =>
          this.configuredTargets.record(viteId(importer), target, configured),
      }),
    });
  }

  resolveFileSync(file: string, specifier: string): string {
    return setupFile(this.paths, specifier, file);
  }

  async nodeEntry(
    source: string,
    importer?: string,
  ): Promise<ViteResolution | null> {
    source = await this.withOwnerAlias(source, importer);
    const target = await this.aliased(source, importer);
    const file = viteFile(target);
    if (file) {
      const info = await fs.stat(file).catch((error: unknown) => {
        if (!missingFile(error)) throw error;
        return null;
      });
      if (info?.isFile())
        return {
          resolved: { id: file, external: true },
          source: target,
          importer: importer ?? file,
        };
      const resolved = await this.module({
        source,
        target,
        candidate: importer ?? file,
        importer,
      });
      return resolved && !resolved.meta?.["vite:alias"]?.noResolved
        ? {
            resolved: { ...resolved, external: true },
            source: target,
            importer: importer ?? file,
          }
        : null;
    }
    if (!this.fetch || !bareSpecifier(target) || target.includes("\0"))
      return null;
    const plan = this.plan(target, importer);
    for (const { importer: candidate, root, keeps } of plan.entries) {
      const anchor = root ? candidate : await viteExistingImporter(candidate);
      if (!anchor) continue;
      try {
        const result = await this.fetch(target, anchor, root);
        if (!("externalize" in result)) continue;
        const file = viteFile(result.externalize);
        if (!file) continue;
        if (!keeps(() => realpathSync(file))) continue;
        recordNodeEntry(this.paths, plan, target, file, this.pathOptions);
        return {
          resolved: { id: file, external: true },
          importer: anchor,
          source: target,
        };
      } catch (error) {
        if (!viteMissingImport(error)) throw error;
      }
    }
    return null;
  }

  sync(
    source: string,
    importer: string,
    resolve: (specifier: string, parent: string) => string,
  ): string {
    return this.nodeTarget(source, () =>
      this.syncTarget(source, importer, resolve),
    );
  }

  /** The module of this side for the one that `select` finds for a config. */
  nodeTarget(source: string, select: () => string): string {
    return recordLookups(this.setupLookups, () =>
      this.confined(select(), source),
    );
  }

  private confined(url: string, source: string): string {
    const file = existingFile(url);
    if (file === undefined) return url;
    const target = pathToFileURL(
      this.resolveFileSync(file, source) + loaderQuery(url),
    );
    ({ search: target.search, hash: target.hash } = new URL(url));
    return target.href;
  }

  syncTarget(
    source: string,
    importer: string,
    resolve: (specifier: string, parent: string) => string,
  ): string {
    let failure: unknown;
    const plan = this.plan(source, importer, { node: true });
    for (const { importer: candidate, keeps } of plan.candidates) {
      try {
        const url = resolve(source, pathToFileURL(candidate).href);
        const file = existingFile(url);
        if (file === undefined || keeps(() => realpathSync(file))) return url;
      } catch (error) {
        if (!viteMissingImport(error)) throw error;
        failure = error;
      }
    }
    throw failure ?? viteMissingModule(source);
  }
}
