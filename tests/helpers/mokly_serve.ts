import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { familyDetailPath } from "../../packages/viewer/src/catalogue/delivery_paths.js";
import {
  currentEntry,
  entryDetailRequest,
} from "../../packages/viewer/src/catalogue/detail_fences.js";
import { readCatalogueIndex } from "../../packages/viewer/src/catalogue/index_reader.js";
import { serveProcess } from "../../scripts/verification/serve-process.mjs";

import { readDetailEntry } from "./detail_files.js";

const workspace = fileURLToPath(new URL("../../", import.meta.url));
export const shim = path.join(workspace, "packages/mokly/bin/mokly.mjs");
const processCleanups = new Map<string, (() => Promise<void>)[]>();

export async function consumer(
  context: { after(cleanup: () => void | Promise<void>): void },
  files: Record<string, string>,
) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-js-serve-"));
  const cleanups: (() => Promise<void>)[] = [];
  processCleanups.set(root, cleanups);
  context.after(async () => {
    const failures: unknown[] = [];
    for (const close of cleanups.toReversed()) {
      try {
        await close();
      } catch (error) {
        failures.push(error);
      }
    }
    processCleanups.delete(root);
    if (failures.length)
      throw new AggregateError(failures, "Serve consumer cleanup failed");
    await fs.rm(root, { recursive: true, force: true });
  });
  await fs.symlink(
    path.join(workspace, "node_modules"),
    path.join(root, "node_modules"),
    "junction",
  );
  for (const [file, text] of Object.entries({
    "mokly.config.json": "{}",
    ...files,
  })) {
    await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await fs.writeFile(path.join(root, file), text);
  }
  return root;
}

export async function serve(
  context: TestContext,
  root: string,
  environment: NodeJS.ProcessEnv = process.env,
  extra: string[] = [],
  watch = false,
  sidecars = 1,
) {
  const managed = await serveProcess(
    [
      shim,
      "serve",
      watch ? "--watch" : "--no-watch",
      "--port",
      "0",
      "--sidecars",
      String(sidecars),
      ...extra,
    ],
    root,
    environment,
  );
  const { child } = managed;
  const exited = once(child, "close").finally(managed.drain);
  const updates = new EventEmitter();
  const output = { stdout: "", stderr: "" };
  for (const stream of ["stdout", "stderr"] as const)
    child[stream].on("data", (chunk: Buffer) => {
      output[stream] += chunk.toString();
      updates.emit(stream);
    });
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null)
      managed.signal("SIGINT");
    await exited;
  };
  const cleanups = processCleanups.get(root);
  if (cleanups) cleanups.push(stop);
  else context.after(stop);
  try {
    await managed.start();
  } catch (error) {
    managed.signal("SIGKILL");
    await exited;
    throw error;
  }
  const signal = AbortSignal.timeout(30_000);
  async function wait(stream: "stdout" | "stderr", pattern: RegExp, from = 0) {
    for (;;) {
      const match = pattern.exec(output[stream].slice(from));
      if (match) return match;
      await Promise.race([
        once(updates, stream, { signal }),
        exited.then(() => {
          throw new Error(`Serve exited before ${pattern}: ${output.stderr}`);
        }),
      ]);
    }
  }
  return {
    child,
    exited,
    output,
    signal,
    wait,
    ready: async () =>
      (
        await wait("stdout", /Mokly listening at (http:\/\/127\.0\.0\.1:\d+)/)
      )[1]!,
    close: async () => {
      await stop();
      const [code] = await exited;
      assert.equal(code, 0, output.stderr);
    },
  };
}

/** Wait for usage and a terminal Changes state through publication events. */
export async function completed(
  url: string,
  signal: AbortSignal,
  path: string,
  request: typeof fetch = fetch,
  options: {
    afterRevision?: number;
    baseCommit?: string;
    settledUsage?: boolean;
    requireReady?: boolean;
  } = {},
) {
  const events = await request(`${url}/mokly-viewer/events`, { signal });
  const stream = events.body!.getReader();
  try {
    for (;;) {
      const index = readCatalogueIndex(
        await (
          await request(`${url}/mokly-viewer/index.json`, { signal })
        ).json(),
      );
      if (
        options.requireReady &&
        ["unavailable", "disabled"].includes(index.changesStatus)
      )
        throw new Error(`Changes is ${index.changesStatus}`);
      const record = currentEntry(index, path);
      if (!record) {
        await stream.read();
        continue;
      }
      const family = entryDetailRequest(record, true).path;
      const response = await request(`${url}/${familyDetailPath(family)}`, {
        signal,
      });
      if (response.status === 404) {
        await stream.read();
        continue;
      }
      const detail = readDetailEntry(await response.json(), path);
      if (
        detail.revision === index.revision &&
        ["ready", "unavailable", "disabled"].includes(index.changesStatus) &&
        detail.workspace !== undefined
      ) {
        const record = currentEntry(index, family);
        assert.ok(record && "detailId" in record);
        assert.equal(detail.detailId, record.detailId);
      }
      if (
        index.revision > (options.afterRevision ?? 0) &&
        (options.baseCommit === undefined ||
          index.baseCommit === options.baseCommit) &&
        detail.revision === index.revision &&
        ["ready", "unavailable", "disabled"].includes(index.changesStatus) &&
        detail.workspace !== undefined &&
        (!options.settledUsage ||
          detail.views.every((view) => view.usage.status !== "pending"))
      )
        return { index, detail };
      await stream.read();
    }
  } finally {
    await stream.cancel();
  }
}
