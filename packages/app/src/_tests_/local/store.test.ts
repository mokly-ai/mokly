import assert from "node:assert/strict";
import test from "node:test";

import type { LocalRepositories } from "../../../../desktop/src/local-bridge";
import { createLocalStore } from "../../local/store";

import { checkoutId, localBridge, localSnapshot } from "./local-fixture";

test("a host event before the repository answer takes priority over each read", async () => {
  const held = Promise.withResolvers<LocalRepositories>();
  let firstRead = true;
  const fixture = localBridge({
    repositories() {
      if (firstRead) {
        firstRead = false;
        fixture.emit(checkoutId, { state: "cli-missing" });
      }
      return held.promise;
    },
  });
  const store = createLocalStore(fixture.bridge);
  const first = store.refresh();
  held.resolve(localSnapshot({ state: "stopped" }));
  await first;
  await store.refresh();
  assert.deepEqual(
    store.getSnapshot(),
    localSnapshot({ state: "cli-missing" }),
  );
});

test("host events after the answer publish the latest state to subscribers", async () => {
  const fixture = localBridge();
  const store = createLocalStore(fixture.bridge);
  const snapshots: (LocalRepositories | undefined)[] = [];
  const unsubscribe = store.subscribe(() =>
    snapshots.push(store.getSnapshot()),
  );
  await store.refresh();
  fixture.emit(checkoutId, { state: "starting" });
  fixture.emit(checkoutId, { state: "failed", message: null });
  assert.deepEqual(
    store.getSnapshot(),
    localSnapshot({ state: "failed", message: null }),
  );
  assert.deepEqual(snapshots, [
    localSnapshot({ state: "stopped" }),
    localSnapshot({ state: "starting" }),
    localSnapshot({ state: "failed", message: null }),
  ]);
  unsubscribe();
  fixture.emit(checkoutId, { state: "stopped" });
  assert.equal(snapshots.length, 3);
});

test("a newer repository answer keeps its place when an older read finishes", async () => {
  const oldest = Promise.withResolvers<LocalRepositories>();
  const newest = Promise.withResolvers<LocalRepositories>();
  const reads = [oldest.promise, newest.promise];
  const fixture = localBridge({
    repositories() {
      const read = reads.shift();
      assert.ok(read);
      return read;
    },
  });
  const store = createLocalStore(fixture.bridge);
  const first = store.refresh();
  const second = store.refresh();
  newest.resolve(localSnapshot({ state: "starting" }, "/new"));
  await second;
  oldest.resolve(localSnapshot({ state: "stopped" }, "/old"));
  await first;
  assert.deepEqual(
    store.getSnapshot(),
    localSnapshot({ state: "starting" }, "/new"),
  );
});
