import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { renderHook, waitFor } from "@testing-library/react";

import { ApiError } from "../../../api/errors";
import type {
  CommentThread,
  CommentThreadReference,
} from "../../../data/comments";
import type { Resource } from "../../../data/use-resource";
import type { ThreadAddress } from "../../../viewer/comments/address";
import { useOpenThread } from "../../../viewer/comments/use-open-thread";
import type { OpenThreadInput } from "../../../viewer/comments/use-open-thread";
import { shownScreen, thread, threadScope } from "../../data/comment-fixtures";

const id = "0198a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b";

/** What the viewer shows: its screen, its list and its reference. */
interface Shown extends Pick<OpenThreadInput, "screen" | "list"> {
  reference?: CommentThreadReference;
}

/** The open thread of an address that names `id`, and what it asked for. */
function opened(over: {
  list?: Resource<readonly CommentThread[]>;
  read?: OpenThreadInput["read"];
  screen?: string;
  refused?: boolean;
  failed?: boolean;
  earlier?: boolean;
}) {
  const did: string[] = [];
  const address: ThreadAddress = {
    thread: id,
    corrected: false,
    earlier: over.earlier === true,
    open: () => undefined,
    toList: () => undefined,
    drop: () => did.push("drop"),
    rename: () => did.push("rename"),
  };
  const input = (
    screen: string | undefined,
    list: OpenThreadInput["list"],
    reference: CommentThreadReference = threadScope.reference,
  ) => ({
    address,
    refused: over.refused === true,
    failed: over.failed,
    list,
    scope: { ...threadScope, reference },
    screen,
    home: (found: CommentThread) => found.anchor.screenPath,
    selectScreen: (path: string) => did.push("select " + path),
    refresh: () => did.push("refresh"),
    read: over.read ?? (async () => []),
  });
  const hook = renderHook<CommentThread | undefined, Shown>(
    ({ screen, list, reference }) =>
      useOpenThread(input(screen, list, reference)),
    {
      initialProps: {
        screen: "screen" in over ? over.screen : shownScreen,
        list: over.list,
      },
    },
  );
  return { hook, did };
}

test("a thread of the shown screen's list opens", () => {
  const { hook, did } = opened({
    list: { status: "ready", value: [thread({ id })] },
  });
  assert.equal(hook.result.current?.id, id);
  assert.deepEqual(did, []);
});

test("a thread on another screen first selects that screen", async () => {
  const { did } = opened({
    list: { status: "ready", value: [] },
    screen: "app/settings",
    read: async () => [thread({ id })],
  });
  await waitFor(() => assert.deepEqual(did, ["select app/home"]));
});

test("a thread outside the reference, or a list that the reader cannot read, leaves the address and keeps the screen", async () => {
  const refused = opened({
    list: { status: "ready", value: [] },
    read: async () => {
      throw failure("not-found");
    },
  });
  await waitFor(() => assert.deepEqual(refused.did, ["drop"]));
  const elsewhere = opened({
    list: { status: "ready", value: [] },
    read: async () => [thread()],
  });
  await waitFor(() => assert.deepEqual(elsewhere.did, ["drop"]));
});

test("once the thread showed open, a change of the screen closes it", async () => {
  const { hook, did } = opened({
    list: { status: "ready", value: [thread({ id })] },
    read: async () => [thread({ id })],
  });
  hook.rerender({
    screen: "app/settings",
    list: { status: "ready", value: [] },
  });
  await waitFor(() => assert.deepEqual(did, ["drop"]));
});

const empty: Resource<readonly CommentThread[]> = {
  status: "ready",
  value: [],
};

function failure(reason: "not-found" | "unavailable") {
  return new ApiError({
    code: reason,
    reason,
    message: "Refused",
    requestId: "request",
    status: reason === "not-found" ? 404 : 503,
  });
}

test("the list decides on a thread of the shown screen: a second list without it leaves the address", async () => {
  const { hook, did } = opened({
    list: empty,
    read: async () => [thread({ id })],
  });
  await waitFor(() => assert.deepEqual(did, ["refresh"]));
  hook.rerender({
    screen: shownScreen,
    list: { status: "ready", value: [thread({ id })] },
  });
  assert.equal(hook.result.current?.id, id);
  assert.deepEqual(did, ["refresh"]);
  const other = opened({ list: empty, read: async () => [thread({ id })] });
  await waitFor(() => assert.deepEqual(other.did, ["refresh"]));
  other.hook.rerender({ screen: shownScreen, list: { ...empty } });
  assert.deepEqual(other.did, ["refresh", "drop"]);
});

test("a read that fails for a while keeps the address, and runs again with the next list", async () => {
  let reads = 0;
  const { hook, did } = opened({
    list: empty,
    read: async () => {
      reads += 1;
      if (reads === 1) throw failure("unavailable");
      return [thread({ id })];
    },
  });
  await waitFor(() => assert.equal(reads, 1));
  await new Promise((done) => setTimeout(done, 0));
  assert.deepEqual(did, []);
  hook.rerender({ screen: shownScreen, list: { ...empty } });
  await waitFor(() => assert.deepEqual(did, ["refresh"]));
});

test("a delete of the open thread closes it, also without an index", () => {
  for (const failed of [false, true]) {
    const { hook, did } = opened({
      list: { status: "ready", value: [thread({ id })] },
      failed,
    });
    hook.rerender({ screen: shownScreen, list: empty });
    assert.deepEqual(did, ["drop"], "failed: " + String(failed));
  }
});

test("a later index that gives the open thread another entry closes it", () => {
  const { anchor } = thread();
  const moved = thread({ id, anchor: { ...anchor, screenPath: "app/menu" } });
  const { hook, did } = opened({ list: { status: "ready", value: [moved] } });
  hook.rerender({ screen: shownScreen, list: empty });
  assert.deepEqual(did, ["drop"]);
});

test("the catalogue's home selects the thread's screen from the list of the reference", () => {
  const { hook, did } = opened({
    screen: undefined,
    list: { status: "ready", value: [thread({ id })] },
  });
  assert.deepEqual(did, ["select " + shownScreen]);
  assert.equal(hook.result.current, undefined);
  const absent = opened({ screen: undefined, list: empty });
  assert.deepEqual(absent.did, ["drop"]);
});

test("a reader whom the API refused the comments loses the key, also without a list", () => {
  assert.deepEqual(opened({ refused: true }).did, ["drop"]);
  assert.deepEqual(opened({}).did, []);
});

test("a search changes no address after its viewer went, and moves no screen of another reference", async () => {
  const answers: ((threads: CommentThread[]) => void)[] = [];
  const read: OpenThreadInput["read"] = () =>
    new Promise((done) => {
      answers.push((threads) => done(threads));
    });
  const gone = opened({ list: empty, read });
  gone.hook.unmount();
  answers[0]([]);
  const next = opened({ list: empty, read, screen: "app/settings" });
  next.hook.rerender({
    screen: "app/settings",
    list: empty,
    reference: { kind: "pull-request", number: 7 },
  });
  answers[1]([thread({ id })]);
  await new Promise((done) => setTimeout(done, 0));
  assert.deepEqual([gone.did, next.did], [[], []]);
  answers[2]([thread({ id })]);
  await waitFor(() => assert.deepEqual(next.did, ["select app/home"]));
});

test("a thread that the earlier key opens gets the key of today", () => {
  const { hook, did } = opened({
    list: { status: "ready", value: [thread({ id })] },
    earlier: true,
  });
  assert.equal(hook.result.current?.id, id);
  assert.deepEqual(did, ["rename"]);
});
