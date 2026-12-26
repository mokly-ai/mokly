import { createHash } from "node:crypto";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parentPort, workerData } from "node:worker_threads";

import type * as StorybookCommon from "storybook/internal/common";

import { detail } from "./errors.js";
import { missingFile } from "./file-digests.js";
import { isRecord } from "./load-storybook-main.js";
import type {
  MainField,
  MainRequest,
  MainResults,
} from "./load-storybook-main.js";
import { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { readEvidence } from "./postcss-evidence.js";
import { fileIdentity } from "./postcss-file-identity.js";
import { observeDescriptors } from "./postcss-read-descriptors.js";
import { observeFileReads } from "./postcss-read-files.js";
import { resolutionMetadata } from "./postcss-resolution-evidence.js";
import { observeStorybookInput } from "./storybook-inputs.js";
import type { StorybookInputs } from "./storybook-inputs.js";
import { withStorybookIo } from "./storybook-load.js";
import { evaluatedMain } from "./storybook-main-candidate.js";
import { withViteConfigResolution } from "./vite-config-resolution.js";
import { ViteLookup } from "./vite-resolution.js";

const request: MainRequest = workerData;
const { openSync, fstatSync, readSync, closeSync } = fs;
const buffer = Buffer.allocUnsafe(64 * 1024);

function descriptorDigest(fd: number): string {
  const hash = createHash("sha256");
  let offset = 0;
  for (;;) {
    const count = readSync(fd, buffer, 0, buffer.length, offset);
    if (count === 0) return hash.digest("hex");
    hash.update(buffer.subarray(0, count));
    offset += count;
  }
}

function moduleDigest(file: string): string | null {
  try {
    const fd = openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    try {
      return fstatSync(fd).isFile() ? descriptorDigest(fd) : null;
    } finally {
      closeSync(fd);
    }
  } catch (error) {
    if (missingFile(error)) return null;
    throw error;
  }
}

async function read(
  { common, base, field }: MainRequest,
  paths: ModulePaths,
): Promise<MainResults[MainField]> {
  const inputs: StorybookInputs = new Map();
  const record = (file: string) =>
    observeStorybookInput(inputs, file, moduleDigest(file));
  let selecting = false;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      const result = next(specifier, context);
      if (selecting) return result;
      if (result.url.startsWith("file:")) record(fileURLToPath(result.url));
      for (const file of resolutionMetadata(
        specifier,
        context.parentURL,
        result.url,
      ))
        record(file);
      return result;
    },
  });
  const recordRead = (file: string, digest: string, canonical?: string) => {
    observeStorybookInput(inputs, file, digest);
    if (canonical && canonical !== file)
      observeStorybookInput(inputs, canonical, digest);
  };
  observeDescriptors((fd, file) => {
    if (!paths.repositoryOwned(file)) return;
    const identity = fileIdentity(fd, file);
    if (!identity) return;
    try {
      recordRead(file, descriptorDigest(fd), identity.canonical);
    } catch {
      // A descriptor that cannot supply bytes keeps its native behaviour.
    }
  });
  observeFileReads();
  let result:
    | Omit<MainResults["stories"], "inputs">
    | Omit<MainResults["framework"], "inputs">;
  let main: string | undefined;
  let unreadableMain: string | undefined;
  try {
    const loader: typeof StorybookCommon = await import(
      pathToFileURL(common).href
    );
    main = loader.getInterpretedFile(base);
    if (!main) throw new Error("no main file found");
    selecting = true;
    const { file, inputs: reads, lookups } = await evaluatedMain(main);
    selecting = false;
    const root = paths.sourceRoot;
    const refused = !inside(root, await fs.promises.realpath(file));
    const recordMain = (input: string) => {
      try {
        record(input);
      } catch (error) {
        unreadableMain = input;
        throw error;
      }
    };
    for (const lookup of refused ? [...reads, ...lookups] : lookups)
      if (inside(root, lookup)) recordMain(lookup);
    if (refused) throw new Error("source is outside sourceRoot");
    reads.forEach(recordMain);
    const config: unknown = await loader.importModule(main);
    result =
      field === "stories"
        ? readStories(loader, config, path.dirname(base), paths.sourceRoot)
        : readFramework(config);
  } catch (error) {
    result = {
      error: detail(error),
      ...(unreadableMain !== undefined && { unreadableMain }),
    };
  } finally {
    hooks.deregister();
  }
  for (const observed of readEvidence([]).reads) {
    if (observed.kind === "whole-file")
      recordRead(observed.path, observed.digest, observed.identity?.canonical);
  }
  return {
    ...result,
    ...(main !== undefined && { main }),
    inputs: new Map(
      [...inputs].sort(([left], [right]) =>
        left < right ? -1 : left > right ? 1 : 0,
      ),
    ),
  };
}

function readFramework(config: unknown): { framework?: string } {
  const framework = isRecord(config) ? config.framework : undefined;
  const name = isRecord(framework) ? framework.name : framework;
  return typeof name === "string" ? { framework: name } : {};
}

function readStories(
  loader: typeof StorybookCommon,
  config: unknown,
  configDir: string,
  workingDir: string,
): Pick<MainResults["stories"], "entries" | "storiesError"> {
  try {
    return {
      entries: normalizeEntries(
        loader,
        isRecord(config) ? config.stories : undefined,
        configDir,
        workingDir,
      ),
    };
  } catch (error) {
    return { storiesError: detail(error) };
  }
}

function normalizeEntries(
  loader: typeof StorybookCommon,
  stories: unknown,
  configDir: string,
  workingDir: string,
): NonNullable<MainResults["stories"]["entries"]> {
  if (!Array.isArray(stories)) throw new Error("expected a stories array");
  return Array.from(stories, (value: unknown, index) => {
    try {
      const entry = typeof value === "string" ? value : readEntry(value);
      const { directory, files, titlePrefix, importPathMatcher } =
        loader.normalizeStoriesEntry(entry, {
          configDir,
          workingDir,
        });
      return {
        directory,
        files,
        titlePrefix,
        matchSource: importPathMatcher.source,
        matchFlags: importPathMatcher.flags,
      };
    } catch (error) {
      throw new Error(`stories[${index}]: ${detail(error)}`, { cause: error });
    }
  });
}

function readEntry(entry: unknown): {
  directory: string;
  files?: string;
  titlePrefix?: string;
} {
  if (!isRecord(entry) || typeof entry.directory !== "string")
    throw new Error("expected a string or an object with a directory");
  if (entry.files !== undefined && typeof entry.files !== "string")
    throw new Error("files must be a string");
  return {
    directory: entry.directory,
    ...(entry.files !== undefined && { files: entry.files }),
    ...(typeof entry.titlePrefix === "string" && {
      titlePrefix: entry.titlePrefix,
    }),
  };
}

const paths = ModulePaths.createSync({
  ...request.side,
  moduleResolution: {
    ...request.side.moduleResolution,
    aliases: {},
    conditions: [],
    mainFields: [],
    resolveExtensions: [],
    loaders: {},
  },
});
const lookup = new ViteLookup(
  paths,
  path.resolve(paths.sourceRoot, request.side.configurationDirectory),
);
parentPort?.postMessage(
  await withStorybookIo(() =>
    withViteConfigResolution(lookup, () => read(request, paths)),
  ),
);
