import path from "node:path";

import type { OnResolveArgs, OnResolveResult } from "esbuild";

import type { PlannedImport } from "../generated/sidecar/PlannedImport.js";
import type { PlannedImportKind } from "../generated/sidecar/PlannedImportKind.js";
import type { ResolutionPlan } from "../generated/sidecar/ResolutionPlan.js";

import { hasBaseCopy } from "./base-copies.js";
import { detail, protocol } from "./errors.js";
import { ModuleFallback } from "./module-fallback.js";
import type { FileMetafile } from "./module-files.js";
import type { ModulePaths } from "./module-paths.js";
import { nativeImport, nativeResolveFilter } from "./native-resolution.js";
import { PackageScope } from "./package-scope.js";
import type { PlanCandidates } from "./plan-candidates.js";
import { PlanBuilder } from "./resolution-plan.js";
import { resolutionOptions } from "./resolution.js";
import { bareSpecifier } from "./specifier.js";
import {
  workspaceImportRequest,
  workspaceTarget,
} from "./workspace-imports.js";

interface Target {
  path: string;
  sideEffects: boolean;
  /** esbuild's own resolution differs from a resolve callback result. */
  distinct: boolean;
}

/** A native compile that is not final: its plan, or none after a failure. */
export interface NativeOutcome {
  plan?: ResolutionPlan;
}

/** The classified imports of one native compile. */
export interface NativePlan {
  /** The native compile produced the full path's result. */
  exact: boolean;
  plan: ResolutionPlan;
}

/**
 * Classify each native import target as the full path would and plan its
 * result. The native compile is exact when every target maps to itself and
 * esbuild gave none a package type, TypeScript settings, or a fallback path,
 * which a resolve callback result never carries. Only then does the native
 * result stand, so only then are the native imports' dependency lookups
 * recorded. An import that may have taken a fallback path stays unplanned, as
 * does an import with a dropped suffix, because the plan holds no suffix.
 * A relative external edge skipped by the hook makes the result inexact, as does
 * a module of a template import whose bytes this side reads from another file.
 */
export async function planNative(
  metafile: FileMetafile,
  paths: ModulePaths,
  skippedRelatives = false,
  candidates?: PlanCandidates,
): Promise<NativePlan> {
  const scope = new PackageScope();
  const fallback = new ModuleFallback(paths, scope);
  const options = {
    ...resolutionOptions(paths.sourceRoot, paths.settings),
    absWorkingDir: paths.configurationDirectory,
  };
  const targets = new Map<string, Promise<Target | undefined>>();
  const target = (file: string, specifier: string) => {
    const key = bareSpecifier(specifier) ? `${specifier}\0${file}` : file;
    let found = targets.get(key);
    if (!found) {
      found = classifyNativeTarget(paths, scope, file, specifier);
      targets.set(key, found);
    }
    return found;
  };
  const edges: Array<{
    importer: string;
    specifier: string;
    directory: string;
    kind: PlannedImportKind;
    file: string;
    target: Promise<Target | undefined>;
  }> = [];
  let exact = !hasBaseCopy(paths, metafile);
  for (const [file, input] of Object.entries(metafile.inputs)) {
    if (!path.isAbsolute(file)) continue;
    const directory = path.dirname(file);
    for (const edge of input.imports) {
      if (
        skippedRelatives &&
        edge.external &&
        !nativeResolveFilter.test(edge.path)
      )
        exact = false;
      if (edge.external || !path.isAbsolute(edge.path)) continue;
      if (edge.original === undefined || edge.written !== undefined)
        exact = false;
      else if (nativeImport(paths, edge.original, directory)) {
        if (bareSpecifier(edge.original)) {
          const location = paths.location(edge.path);
          if (paths.repositoryOwned(location.file)) {
            const request = workspaceImportRequest(
              paths,
              edge.original,
              directory,
              options,
              edge.path,
            );
            if (
              request &&
              (request.pkg.retry ||
                workspaceTarget(
                  paths,
                  request.pkg,
                  edge.path,
                  request.pkg.installation,
                ) !== location.file)
            ) {
              exact = false;
              continue;
            }
          }
        }
        edges.push({
          importer: file,
          specifier: edge.original,
          directory,
          kind: edge.kind,
          file: edge.path,
          target: target(edge.path, edge.original),
        });
      }
    }
  }
  const builder = new PlanBuilder();
  const usage: Array<() => Promise<void>> = [];
  for (const edge of edges) {
    const resolved = await edge.target;
    if (!resolved || resolved.distinct) exact = false;
    if (
      !resolved ||
      (resolved.path !== edge.file && paths.repositoryOwned(resolved.path)) ||
      (await fallback.possible(
        edge.specifier,
        edge.directory,
        edge.kind,
        edge.file,
      ))
    ) {
      exact = false;
      continue;
    }
    candidates?.selected(edge.file);
    builder.addImport(
      edge.importer,
      edge.specifier,
      edge.kind,
      resolved.path,
      resolved.sideEffects,
    );
    usage.push(() =>
      paths.dependencyUsage.resolved(
        edge.specifier,
        edge.directory,
        resolved.path,
      ),
    );
  }
  if (exact) await Promise.all(usage.map((record) => record()));
  return { exact, plan: builder.plan };
}

/** The full path's result for a planned import, without a round trip. */
export async function plannedResult(
  paths: ModulePaths,
  args: OnResolveArgs,
  plan: ResolutionPlan,
  planned: PlannedImport,
): Promise<OnResolveResult> {
  try {
    const target = plan.paths[planned[3]];
    if (target === undefined) protocol("invalid resolution plan reference");
    const file = paths.workspaceSource(target, args.path) ?? target;
    paths.observe(file);
    await paths.dependencyUsage.resolved(args.path, args.resolveDir, file);
    return { path: file, sideEffects: planned[4] };
  } catch (error) {
    return { errors: [{ text: detail(error) }] };
  }
}

/** A target that the full path rejects stays unplanned, so it reports there. */
export async function classifyNativeTarget(
  paths: ModulePaths,
  scope: PackageScope,
  file: string,
  specifier?: string,
): Promise<Target | undefined> {
  try {
    const resolved = await paths.resolve(file, specifier);
    return {
      path: resolved,
      sideEffects: await scope.sideEffects(file),
      distinct: resolved !== file || (await scope.parseSettings(file)),
    };
  } catch {
    return undefined;
  }
}
