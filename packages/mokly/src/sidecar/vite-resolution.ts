import { realpathSync } from "node:fs";
import fs from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { Alias, DevEnvironment } from "vite";

import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { canonicalCandidate } from "./resolution-inputs.js";
import type { CanonicalCandidate } from "./resolution-inputs.js";
import { LookupRecord, recordLookups } from "./resolution-lookups.js";
import { bareSpecifier } from "./specifier.js";
import { ViteConfiguredTargets } from "./vite-configured-targets.js";
import {
  listVitePath,
  recordViteImport,
  recordVitePackage,
  viteLookupImporters,
  viteExistingImporter,
  viteKeepsResult,
  viteMissingImport,
} from "./vite-lookup-paths.js";
import { missingTarget, recordMissingVitePath } from "./vite-missing-paths.js";
import type { VitePathOptions } from "./vite-missing-paths.js";
import type { ViteOwnerAliases } from "./vite-owner-aliases.js";
import type { loadVite } from "./vite-peers.js";
import { reachedName, viteContainerResolver } from "./vite-resolve-dispatch.js";
import type { ViteResolution, ViteResolve } from "./vite-resolve-dispatch.js";
import { viteFile, viteId } from "./vite-urls.js";

/** The setup, modules, peers, and native packages share one lookup policy. */
export class ViteLookup {
  private alias: (
    source: string,
    importer?: string,
  ) => Promise<string | undefined> = async () => undefined;
  private module: ViteResolve = async () => null;
  private inline: ViteResolve = async () => null;
  private fetch: DevEnvironment["fetchModule"] | undefined;
  aliases: readonly Alias[] = [];
  root = "";
  dedupe: readonly string[] = [];
  private pathOptions: VitePathOptions = {};
  ownerAliases: ViteOwnerAliases | undefined;
  /** The lookups of the config modules, which Node keeps for later requests. */
  setupLookups = new LookupRecord();
  mockPackages: ReadonlySet<string> = new Set();
  mockFiles: ReadonlySet<string> = new Set();
  readonly configuredTargets = new ViteConfiguredTargets();

  constructor(
    public paths: ModulePaths,
    readonly directory: string,
  ) {}

  bind(
    vite: Awaited<ReturnType<typeof loadVite>>["api"],
    environment: DevEnvironment,
  ): void {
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
    this.fetch = environment.fetchModule.bind(environment);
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
    const candidates = this.importers(target, importer);
    const [from] = candidates.importers;
    const local = await listVitePath(this, target, from!);
    for (const [index, candidate] of candidates.importers.entries()) {
      const request = { source: selectedSource, target, candidate, importer };
      let resolved = await dispatch(request);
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
      if (
        selected &&
        !viteKeepsResult(this.paths, candidates, index, () => selected.file)
      )
        continue;
      if (file && selected) {
        await recordViteImport(this, target, from!, file, local);
        const confined = await this.resolveFile(
          file,
          target,
          selected,
          importer,
        ).catch(missingTarget(this, file, from!, this.pathOptions));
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
    recordMissingVitePath(this, target, from!, this.pathOptions);
    return null;
  }

  importers(source: string, importer?: string, probe?: boolean) {
    const { paths, directory } = this;
    return viteLookupImporters(paths, directory, source, importer, probe);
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
    return this.paths.resolveSync(file, specifier, undefined, {
      mappedTargetHint: true,
    });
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
    const candidates = this.importers(target, importer);
    for (const [index, candidate] of candidates.importers.entries()) {
      const anchor = await viteExistingImporter(candidate);
      if (!anchor) continue;
      try {
        const result = await this.fetch(target, anchor, { cached: false });
        if (!("externalize" in result)) continue;
        const file = viteFile(result.externalize);
        if (!file) continue;
        const real = () => realpathSync(file);
        if (!viteKeepsResult(this.paths, candidates, index, real)) continue;
        recordVitePackage(this, target, candidates.importers[0]!, file);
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
    return recordLookups(this.setupLookups, () =>
      this.confinedTarget(source, importer, resolve),
    );
  }

  private confinedTarget(
    source: string,
    importer: string,
    resolve: (specifier: string, parent: string) => string,
  ): string {
    const url = this.syncTarget(source, importer, resolve);
    if (!url.startsWith("file:")) return url;
    const target = new URL(url);
    const confined = pathToFileURL(
      this.resolveFileSync(fileURLToPath(target), source),
    );
    confined.search = target.search;
    confined.hash = target.hash;
    return confined.href;
  }

  syncTarget(
    source: string,
    importer: string,
    resolve: (specifier: string, parent: string) => string,
  ): string {
    let failure: unknown;
    const candidates = this.importers(source, importer);
    for (const [index, candidate] of candidates.importers.entries()) {
      try {
        const url = resolve(source, pathToFileURL(candidate).href);
        if (!url.startsWith("file:")) return url;
        const file = fileURLToPath(url);
        const real = () => realpathSync(file);
        if (!viteKeepsResult(this.paths, candidates, index, real)) continue;
        return url;
      } catch (error) {
        if (!viteMissingImport(error)) throw error;
        failure = error;
      }
    }
    throw (
      failure ??
      Object.assign(new Error(`could not resolve ${source}`), {
        code: "MODULE_NOT_FOUND",
      })
    );
  }
}
