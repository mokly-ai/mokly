import { realpathSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

import type { Message } from "postcss";

import type { CssResult } from "../generated/sidecar/CssResult.js";
import type { ProcessCssParams } from "../generated/sidecar/ProcessCssParams.js";

import { detail } from "./errors.js";
import { parentInput } from "./parent-input.js";
import { guardParentOutput } from "./parent-output.js";
import { inside } from "./path-scope.js";
import { PostcssError, pluginFailure } from "./postcss-errors.js";
import {
  beginReadEvidenceGeneration,
  initializeReadEvidenceGeneration,
  loadedModulePaths,
  observeModuleLoads,
  preloadedObserver,
  readEvidence,
} from "./postcss-evidence.js";
import { loadPostcss } from "./postcss-loader.js";
import { postcssLookups } from "./postcss-lookups.js";
import { bundledPostcssSource } from "./postcss-module.js";
import { observeModulePaths, postcssRequest } from "./postcss-path-hooks.js";
import { PostcssPhases } from "./postcss-phases.js";
import { observeFileReads } from "./postcss-read-files.js";
import { absentCandidates } from "./postcss-relative-source.js";
import {
  configureResolution,
  loadedFiles,
  nodeLoadedFiles,
} from "./postcss-resolution.js";

type WorkerData = Pick<
  ProcessCssParams,
  "context" | "sourceRoot" | "moduleResolution" | "repositoryRoots" | "postcss"
>;

/** Rebase a report through an alternate checkout name and keep links below it. */
function dependencyPath(
  root: string,
  reported: string,
  rootAliases: Map<string, boolean>,
): string {
  if (!path.isAbsolute(reported)) return reported;
  if (inside(root, reported))
    return path.join(root, path.relative(root, reported));

  const absolute = path.resolve(reported);
  for (let candidate = absolute; ;) {
    let matches = rootAliases.get(candidate);
    if (matches === undefined) {
      try {
        matches = realpathSync.native(candidate) === root;
      } catch {
        matches = false;
      }
      rootAliases.set(candidate, matches);
    }
    if (matches) return path.join(root, path.relative(candidate, absolute));
    const parent = path.dirname(candidate);
    if (parent === candidate) return reported;
    candidate = parent;
  }
}

/** PostCSS keeps the messages of a failed run only in the untyped `result` of its lazy result. */
function partialMessages(run: object): readonly Message[] {
  const { result } = run as { result?: { messages?: Message[] } };
  return result?.messages ?? [];
}

/** The absolute path of each file and folder that a plugin reported. */
function reportedFiles(
  messages: readonly Message[],
  root: string,
  stylesheet: string,
): string[] {
  const aliases = new Map<string, boolean>();
  return messages.flatMap(({ type, file, dir }) => {
    const reported: unknown =
      type === "dependency" ? file : type === "dir-dependency" ? dir : "";
    return typeof reported === "string" && reported
      ? [
          path.resolve(
            path.dirname(stylesheet),
            dependencyPath(root, reported, aliases),
          ),
        ]
      : [];
  });
}

guardParentOutput();
const parent = parentInput();
const phases = new PostcssPhases(
  { now: () => performance.now() },
  (line) =>
    process.env.MOKLY_POSTCSS_PHASES === "1" &&
    process.send?.({ event: "postcss-phase", line }),
);
parent.stream.on("error", () => process.exit(1));
process.on("disconnect", () => process.exit());
const spawned = phases.start("spawn");
process.once("message", (workerData: WorkerData) => {
  spawned("ok");
  initializeReadEvidenceGeneration(workerData.context);
  if (!preloadedObserver()) {
    observeFileReads();
    observeModulePaths();
  }
  observeModuleLoads((url) => phases.moduleUrl(url));
  const resolution = configureResolution(workerData);
  const configuration = resolution.then((paths) =>
    postcssRequest(() => loadPostcss(workerData.postcss, paths, phases)).then(
      (loaded) => ({
        ...loaded,
        paths,
      }),
    ),
  );
  configuration.catch(() => {});
  process.on(
    "message",
    async ({ id, params }: { id: number; params: ProcessCssParams }) => {
      let reported: () => string[] = () => [];
      try {
        beginReadEvidenceGeneration(params.context);
        const { processor, modules, paths } = await configuration;
        const result = await phases.run("stylesheet-run", () =>
          postcssRequest(() => {
            const run = processor.process(params.text, {
              from: params.sourcePath,
              map: false,
            });
            reported = () =>
              reportedFiles(
                partialMessages(run),
                paths.sourceRoot,
                params.sourcePath,
              );
            return run.catch((error: unknown) => {
              throw pluginFailure(error, paths.name(params.sourcePath));
            });
          }),
        );
        const nodeLoads = nodeLoadedFiles(
          paths.sourceRoot,
          loadedModulePaths(),
        );
        const moduleFiles = new Set([
          ...modules,
          ...paths.resolvedDependencies,
          ...loadedFiles(paths.sourceRoot),
          ...nodeLoads.keys(),
        ]);
        const dependencies: CssResult["dependencies"] = [...moduleFiles].map(
          (path) => {
            const node = nodeLoads.get(path);
            const source =
              bundledPostcssSource(path) ??
              (node === undefined
                ? undefined
                : node
                  ? "node-package-require"
                  : "node");
            return { kind: "file", path, ...(source ? { source } : {}) };
          },
        );
        const rootAliases = new Map<string, boolean>();
        for (const message of result.messages) {
          if (
            message.type !== "dependency" &&
            message.type !== "dir-dependency"
          )
            continue;
          const reported =
            message.type === "dependency" ? message.file : message.dir;
          if (
            typeof reported !== "string" ||
            !reported ||
            (message.glob !== undefined && typeof message.glob !== "string")
          )
            throw new PostcssError({
              kind: "dependency",
              plugin:
                typeof message.plugin === "string" ? message.plugin : "unknown",
              stylesheet: paths.name(params.sourcePath),
            });
          dependencies.push({
            kind: message.type === "dependency" ? "file" : "directory",
            path: dependencyPath(paths.sourceRoot, reported, rootAliases),
            ...(message.type === "dependency" ? { source: "plugin" } : {}),
            ...(typeof message.plugin === "string"
              ? { plugin: message.plugin }
              : {}),
            ...(typeof message.glob === "string" ? { glob: message.glob } : {}),
          });
        }
        process.send?.({
          id,
          result: {
            text: result.css,
            readEvidence: {
              ...readEvidence(moduleFiles),
              absent: absentCandidates(),
            },
            dependencies,
            unmappedDependencyDirectories: [
              ...paths.dependencyUsage.unmapped,
            ].sort(),
          },
        });
      } catch (error) {
        const lookups = await resolution
          .then((paths) => postcssLookups(paths, error, reported()))
          .catch(() => undefined);
        process.send?.({
          id,
          error: detail(error),
          ...(error instanceof PostcssError ? { postcss: error.failure } : {}),
          ...(lookups ? { lookups } : {}),
        });
      }
    },
  );
});
