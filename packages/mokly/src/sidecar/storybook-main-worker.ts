import { createHash } from "node:crypto";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parentPort, workerData } from "node:worker_threads";

import type * as StorybookCommon from "storybook/internal/common";

import { detail } from "./errors.js";
import { missingFile } from "./file-digests.js";
import { openedState } from "./file-states.js";
import { isRecord } from "./load-storybook-main.js";
import type {
  MainField,
  MainRequest,
  MainResults,
} from "./load-storybook-main.js";
import { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { followWholeReads } from "./postcss-evidence.js";
import { fileIdentity } from "./postcss-file-identity.js";
import { observeDescriptors } from "./postcss-read-descriptors.js";
import { observeFileReads } from "./postcss-read-files.js";
import { resolutionMetadata } from "./postcss-resolution-evidence.js";
import { withStorybookIo } from "./storybook-load.js";
import { evaluatedMain } from "./storybook-main-candidate.js";
import type { MainMessage } from "./storybook-main-reads.js";
import {
  observeHelpers,
  observeWrites,
  writtenThrough,
} from "./storybook-main-writes.js";
import { withViteConfigResolution } from "./vite-config-resolution.js";
import { ViteLookup } from "./vite-resolution.js";

type Outcome = {
  [Field in MainField]: Omit<MainResults[Field], "inputs">;
}[MainField];

const request: MainRequest = workerData;
const { openSync, fstatSync, readSync, closeSync } = fs;
const buffer = Buffer.allocUnsafe(64 * 1024);

/** The parent keeps each record, because `main.*` can end this worker at any time. */
function post(message: MainMessage): void {
  parentPort?.postMessage(message);
}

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

/** The state of a path without the hooks of this worker, or `null` for no file. */
function leftState(file: string): string | null | undefined {
  try {
    const fd = openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    try {
      return openedState(fd);
    } finally {
      closeSync(fd);
    }
  } catch (error) {
    return missingFile(error) ? null : undefined;
  }
}

async function read(
  { common, base, field }: MainRequest,
  paths: ModulePaths,
): Promise<Outcome> {
  const seen = new Set<string>();
  const folders = new Set<string>();
  const left = (files: Iterable<string>) => {
    const states = new Map<string, string | null>();
    for (const file of files) {
      const state = leftState(file);
      if (state !== undefined) states.set(file, state);
      if (typeof state !== "string") folders.add(file);
    }
    post({ kind: "left", states });
  };
  /** The first read of a file in a folder that the load changed shows what the load left there. */
  const see = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    if ([...folders].some((folder) => inside(folder, file))) left([file]);
  };
  const input = (file: string, digest: string | null) => {
    see(file);
    post({ kind: "input", file, digest });
  };
  const record = (file: string) => input(file, moduleDigest(file));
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
  const wrote = (files: string[]) => post({ kind: "write", files });
  observeWrites({
    before: wrote,
    after: (files) => {
      left(files);
      const below = (file: string) =>
        files.some((folder) => folders.has(folder) && inside(folder, file));
      left([...seen].filter(below));
    },
  });
  observeHelpers((running) => post({ kind: "helper", running }));
  observeDescriptors(
    (fd, file) => {
      if (!paths.repositoryOwned(file)) return;
      const identity = fileIdentity(fd, file);
      if (!identity) return;
      try {
        const digest = descriptorDigest(fd);
        for (const name of names(file, identity.canonical)) input(name, digest);
      } catch {
        // A descriptor that cannot supply bytes keeps its native behaviour.
      }
    },
    (file) => wrote(writtenThrough(file)),
  );
  observeFileReads();
  followWholeReads(({ path: file, digest, identity }) => {
    const files = names(file, identity?.canonical);
    files.forEach(see);
    post({ kind: "read", files, digest });
  });
  let result: Outcome;
  let main: string | undefined;
  let unreadableMain: string | undefined;
  try {
    const loader: typeof StorybookCommon = await import(
      pathToFileURL(common).href
    );
    main = loader.getInterpretedFile(base);
    if (!main) throw new Error("no main file found");
    selecting = true;
    const evaluated = await evaluatedMain(main);
    selecting = false;
    const local = (file: string) => inside(paths.sourceRoot, file);
    for (const file of evaluated.skipped.filter(local)) input(file, null);
    for (const file of evaluated.inputs.filter(local)) {
      try {
        record(file);
      } catch (error) {
        unreadableMain = file;
        throw error;
      }
    }
    if (!local(await fs.promises.realpath(evaluated.file)))
      throw new Error("source is outside sourceRoot");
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
  return { ...result, ...(main !== undefined && { main }) };
}

function names(file: string, canonical: string | undefined): string[] {
  return canonical && canonical !== file ? [file, canonical] : [file];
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
post({
  kind: "result",
  result: await withStorybookIo(() =>
    withViteConfigResolution(lookup, () => read(request, paths)),
  ),
});
