import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { Worker } from "node:worker_threads";

import type { ReadStorybookParams } from "../generated/sidecar/ReadStorybookParams.js";
import type { StorybookEntry } from "../generated/sidecar/StorybookEntry.js";

import { detail } from "./errors.js";
import { inside, logical } from "./path-scope.js";
import { observeStorybookInput } from "./storybook-inputs.js";
import type { StorybookInputs } from "./storybook-inputs.js";
import { withStorybookIo } from "./storybook-load.js";

// The workspace devDependency pins the Storybook versions used by the tests.
export const testedStorybookRange = "^10.6.2";

export const testedViteRange = "^8.1.6";

export type MainSide = Omit<ReadStorybookParams, "folder" | "optional">;

export interface MainRequest {
  common: string;
  base: string;
  side: MainSide;
  stories: boolean;
}

export interface MainResult {
  framework?: string;
  entries?: StorybookEntry[];
  storiesError?: string;
  error?: string;
  unreadableMain?: string;
  inputs: StorybookInputs;
}

export async function loadMain(
  file: string,
  directory: string,
  manifest: string,
  {
    sourceRoot: root,
    configurationDirectory,
    repositoryRoots,
    moduleResolution,
  }: MainSide,
  stories: boolean,
): Promise<MainResult> {
  let version = "unknown";
  const failure = (error: unknown) =>
    `${logical(root, file)}: Storybook ${version} (tested ${testedStorybookRange}): ${detail(error)}`;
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
    if (!inside(root, await fs.realpath(file)))
      throw new Error("source is outside sourceRoot");
  } catch (error) {
    return { error: failure(error), inputs: new Map() };
  }
  const result = await runMain({
    common,
    base: path.join(directory, "main"),
    side: {
      sourceRoot: root,
      configurationDirectory,
      repositoryRoots,
      moduleResolution,
    },
    stories,
  }).catch((error: unknown): MainResult => ({
    error: detail(error),
    inputs: new Map(),
  }));
  observeStorybookInput(
    result.inputs,
    manifest,
    createHash("sha256").update(bytes).digest("hex"),
  );
  if (result.error !== undefined) result.error = failure(result.error);
  if (result.storiesError !== undefined)
    result.storiesError = failure(result.storiesError);
  return result;
}

async function runMain(request: MainRequest): Promise<MainResult> {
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
  try {
    return await new Promise<MainResult>((resolve, reject) => {
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.once("exit", (code) =>
        reject(new Error(`Storybook loader exited with code ${code}`)),
      );
    });
  } finally {
    await worker.terminate();
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
