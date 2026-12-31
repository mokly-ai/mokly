import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { Worker } from "node:worker_threads";

import type { MainFolders } from "../generated/sidecar/MainFolders.js";
import type { MainLoad } from "../generated/sidecar/MainLoad.js";
import type { ReadStorybookParams } from "../generated/sidecar/ReadStorybookParams.js";
import type { StorybookEntry } from "../generated/sidecar/StorybookEntry.js";

import { detail } from "./errors.js";
import { logical } from "./path-scope.js";
import { observeStorybookInput } from "./storybook-inputs.js";
import type { StorybookInputs } from "./storybook-inputs.js";
import { withStorybookIo } from "./storybook-load.js";
import type { MainMessage } from "./storybook-main-messages.js";
import { MainReads } from "./storybook-main-reads.js";
import { walkFolders } from "./storybook-main-walk.js";
import type { FolderWalk } from "./storybook-main-walk.js";

// The workspace devDependency pins the Storybook versions used by the tests.
export const testedStorybookRange = "^10.6.2";

export const testedViteRange = "^8.1.7";

export type MainSide = Omit<
  ReadStorybookParams,
  "folder" | "optional" | "mainFolders"
>;

export interface MainRequest {
  common: string;
  base: string;
  side: MainSide;
  field: MainField;
  /** Whether the parent looks at the folders before the first process or thread. */
  walks: boolean;
}

export interface MainResult {
  /** The file that Storybook selected, also when its load failed. */
  main?: string;
  error?: string;
  unreadableMain?: string;
  /** A process of the load still ran at its end, so it can change each file later. */
  running?: true;
  inputs: StorybookInputs;
}

/** The result of a load for each field of main.* that a request can name. */
export interface MainResults {
  stories: MainResult & { entries?: StorybookEntry[]; storiesError?: string };
  framework: MainResult & { framework?: string };
}

export type MainField = keyof MainResults;

let onLoad: ((load: MainLoad) => void) | undefined;

/** Give what each later load reads and changes to `listener`. */
export function observeMainLoads(listener: (load: MainLoad) => void): void {
  onLoad = listener;
}

/** Give the files that a Vite request changed to the same listener. */
export function reportMainLoad(load: MainLoad): void {
  onLoad?.(load);
}

/** Load main.* for one field. `file` names it until Storybook selects it. */
export async function loadMain<Field extends MainField>(
  file: string,
  directory: string,
  manifest: string,
  {
    sourceRoot: root,
    configurationDirectory,
    repositoryRoots,
    moduleResolution,
  }: MainSide,
  field: Field,
): Promise<MainResults[Field]> {
  let version = "unknown";
  const failure = (error: unknown, main = file) =>
    `${logical(root, main)}: Storybook ${version} (tested ${testedStorybookRange}): ${detail(error)}`;
  let bytes: Buffer;
  let common: string;
  try {
    bytes = await fs.readFile(manifest);
    const json: unknown = JSON.parse(bytes.toString());
    if (isRecord(json) && typeof json.version === "string")
      version = json.version;
    common = withStorybookIo(() =>
      createRequire(manifest).resolve("storybook/internal/common"),
    );
  } catch (error) {
    return { error: failure(error), inputs: new Map() };
  }
  const result = await runMain<Field>({
    common,
    base: path.join(directory, "main"),
    side: {
      sourceRoot: root,
      configurationDirectory,
      repositoryRoots,
      moduleResolution,
    },
    field,
    walks: mainFolders !== undefined,
  });
  observeStorybookInput(
    result.inputs,
    manifest,
    createHash("sha256").update(bytes).digest("hex"),
  );
  if (result.error !== undefined)
    result.error = failure(result.error, result.main);
  if ("storiesError" in result && result.storiesError !== undefined)
    result.storiesError = failure(result.storiesError, result.main);
  return result;
}

let mainFolders: MainFolders | undefined;
let lastWalk: FolderWalk | undefined;

/**
 * Take the folders in which each later load finds what its processes and threads change. Without
 * them, Serve sees no such change apart from the files that the load reads.
 */
export function watchMainFolders(folders: MainFolders | undefined): void {
  mainFolders = folders;
}

/** Look at the folders of `watchMainFolders` in `root`. */
function walkMainFolders(root: string): FolderWalk | undefined {
  if (!mainFolders) return undefined;
  const { roots, known, paths } = mainFolders;
  const at = (names: string[]) => names.map((name) => path.join(root, name));
  const folders = { roots: at(roots), known: at(known), paths: at(paths) };
  lastWalk = walkFolders(root, folders, lastWalk?.folders);
  return lastWalk;
}

async function runMain<Field extends MainField>(
  request: MainRequest & { field: Field },
): Promise<MainResults[Field]> {
  // Storybook registers an async TypeScript loader. Keep that loader and the
  // config's module cache local to this read, even across edits in Serve.
  const extension = path.extname(new URL(import.meta.url).pathname);
  const worker = new Worker(
    new URL(`./storybook-main-worker${extension}`, import.meta.url),
    {
      workerData: request,
      stdout: true,
      stderr: true,
    },
  );
  worker.stdout.resume();
  worker.stderr.resume();
  const reads = new MainReads();
  const ended = (error: unknown): MainResults[Field] => ({
    error: detail(error),
    ...(reads.running && { running: true }),
    inputs: reads.unwrittenInputs(),
  });
  try {
    return await new Promise<MainResults[Field]>((resolve) => {
      let failure: unknown;
      worker.on("message", (message: MainMessage<Field>) => {
        if (message.kind === "walk") {
          try {
            reads.walk = walkMainFolders(request.side.sourceRoot);
          } finally {
            Atomics.store(message.done, 0, 1);
            Atomics.notify(message.done, 0);
          }
        } else if (message.kind !== "result") reads.add(message);
        else
          resolve({
            ...message.result,
            ...(reads.running && { running: true }),
            inputs: reads.inputs(),
          } as MainResults[Field]);
      });
      worker.once("error", (error) => {
        failure = error;
      });
      // Node delivers each sent message before `exit`, but not before `error`.
      worker.once("exit", (code) => {
        failure ??= new Error(`Storybook loader exited with code ${code}`);
        resolve(ended(failure));
      });
    });
  } finally {
    await worker.terminate();
    if (onLoad) onLoad(await reads.load(request.side.sourceRoot));
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
