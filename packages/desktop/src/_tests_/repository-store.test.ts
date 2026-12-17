import assert from "node:assert/strict";
import test from "node:test";

import { createRepositoryStore } from "../repository-store.js";

import { settled } from "./lifecycle-fixture.js";

const first = { folder: "/first", configPath: "mokly.config.json" };
const second = { folder: "/second", configPath: "source/mokly.config.json" };
const storePath = "/data/repositories.json";
const unexpectedWarning = (error: unknown) => assert.fail(String(error));

function memoryFiles() {
  const contents = new Map<string, string>();
  return {
    contents,
    async read(path: string) {
      const text = contents.get(path);
      if (text === undefined)
        throw Object.assign(new Error("missing"), { code: "ENOENT" });
      return text;
    },
    async write(path: string, text: string) {
      contents.set(path, text);
    },
    async rename(from: string, to: string) {
      const text = contents.get(from);
      assert.ok(text !== undefined);
      contents.set(to, text);
      contents.delete(from);
    },
    async remove(path: string) {
      contents.delete(path);
    },
  };
}

test("a fresh store reads empty and serialized atomic writes survive restart in adding order", async () => {
  const disk = memoryFiles();
  const entered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const events: string[] = [];
  let saves = 0;
  const store = createRepositoryStore(
    "/data",
    {
      ...disk,
      async rename(from, to) {
        events.push(`rename ${from} ${to}`);
        if (saves++ === 0) {
          entered.resolve();
          await release.promise;
        }
        await disk.rename(from, to);
      },
    },
    unexpectedWarning,
  );

  assert.deepEqual(await store.list(), []);
  const savingFirst = store.add(first);
  const savingSecond = store.add(second);
  await entered.promise;
  await settled();
  events.push("release first save");
  assert.deepEqual([...disk.contents.keys()], ["/data/repositories.json.tmp"]);
  release.resolve();
  await Promise.all([savingFirst, savingSecond]);
  assert.deepEqual(events, [
    "rename /data/repositories.json.tmp /data/repositories.json",
    "release first save",
    "rename /data/repositories.json.tmp /data/repositories.json",
  ]);
  const reopened = createRepositoryStore("/data", disk, unexpectedWarning);
  assert.deepEqual(await reopened.list(), [
    { folder: "/first", configPath: "mokly.config.json" },
    { folder: "/second", configPath: "source/mokly.config.json" },
  ]);
});

test("a second add keeps the repository's original configuration and order", async () => {
  const disk = memoryFiles();
  const store = createRepositoryStore("/data", disk, unexpectedWarning);
  await store.add(first);
  await store.add(second);
  assert.deepEqual(
    await store.add({
      folder: "/first",
      configPath: "different/mokly.config.json",
    }),
    {
      folder: "/first",
      configPath: "mokly.config.json",
    },
  );
  assert.deepEqual(await store.list(), [
    { folder: "/first", configPath: "mokly.config.json" },
    { folder: "/second", configPath: "source/mokly.config.json" },
  ]);
});

test("a damaged store warns and the next save replaces it", async () => {
  const disk = memoryFiles();
  const warnings: unknown[] = [];
  disk.contents.set(storePath, '{"folder":"/discarded"}');
  const store = createRepositoryStore("/data", disk, (warning) =>
    warnings.push(warning),
  );
  assert.deepEqual(await store.list(), []);
  assert.deepEqual(warnings, [{ code: "REPOSITORY_STORE_DAMAGED" }]);
  await store.add(second);
  assert.equal(
    disk.contents.get(storePath),
    '[{"folder":"/second","configPath":"source/mokly.config.json"}]',
  );
});

test("a failed rename preserves saved entries and releases the queue for the next add", async () => {
  const disk = memoryFiles();
  disk.contents.set(
    storePath,
    '[{"folder":"/first","configPath":"mokly.config.json"}]',
  );
  const failed = new Error("rename failed");
  let fail = true;
  const store = createRepositoryStore(
    "/data",
    {
      ...disk,
      async rename(from, to) {
        if (fail) throw failed;
        return disk.rename(from, to);
      },
    },
    unexpectedWarning,
  );
  await assert.rejects(store.add(second), failed);
  assert.deepEqual([...disk.contents.keys()], ["/data/repositories.json"]);
  assert.deepEqual(await store.list(), [
    { folder: "/first", configPath: "mokly.config.json" },
  ]);
  fail = false;
  await store.add(second);
  assert.deepEqual(await store.list(), [
    { folder: "/first", configPath: "mokly.config.json" },
    { folder: "/second", configPath: "source/mokly.config.json" },
  ]);
});
