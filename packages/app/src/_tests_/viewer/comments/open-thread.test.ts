import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { renderHook, waitFor } from "@testing-library/react";

import { ApiError } from "../../../api/errors";
import type { Thread } from "../../../data/comments";
import type { Resource } from "../../../data/use-resource";
import type { ThreadAddress } from "../../../viewer/comments/address";
import { useOpenThread } from "../../../viewer/comments/use-open-thread";
import type { OpenThreadInput } from "../../../viewer/comments/use-open-thread";
import { thread, threadScope } from "../../data/comment-fixtures";

const id = "0198a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b";

/** The open thread of an address that names `id`, and what it asked for. */
function opened(over: {
  list: Resource<readonly Thread[]>;
  read?: OpenThreadInput["read"];
  screen?: string;
}) {
  const did: string[] = [];
  const address: ThreadAddress = {
    thread: id,
    corrected: false,
    open: () => undefined,
    toList: () => undefined,
    drop: () => did.push("drop"),
  };
  const input = (screen: string, list: Resource<readonly Thread[]>) => ({
    address,
    list,
    branch: threadScope.branch,
    screen,
    selectScreen: (path: string) => did.push("select " + path),
    put: (made: Thread) => did.push("put " + made.id),
    ...(over.read === undefined ? {} : { read: over.read }),
  });
  const hook = renderHook(
    ({ screen, list }: { screen: string; list: Resource<readonly Thread[]> }) =>
      useOpenThread(input(screen, list)),
    {
      initialProps: {
        screen: over.screen ?? threadScope.screenPath,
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
    read: async () => thread({ id }),
  });
  await waitFor(() => assert.deepEqual(did, ["select app/home"]));
});

test("a thread that the reader cannot read, or outside the publication's scope, leaves the address", async () => {
  const refused = opened({
    list: { status: "ready", value: [] },
    read: async () => {
      throw new ApiError({
        code: "not-found",
        reason: "not-found",
        message: "Gone",
        requestId: "request",
        status: 404,
      });
    },
  });
  await waitFor(() => assert.deepEqual(refused.did, ["drop"]));
  const elsewhere = opened({
    list: { status: "ready", value: [] },
    read: async () => thread({ id, branch: "other" }),
  });
  await waitFor(() => assert.deepEqual(elsewhere.did, ["drop"]));
});

test("once the thread showed open, a change of the screen closes it", async () => {
  const { hook, did } = opened({
    list: { status: "ready", value: [thread({ id })] },
    read: async () => thread({ id }),
  });
  hook.rerender({
    screen: "app/settings",
    list: { status: "ready", value: [] },
  });
  await waitFor(() => assert.deepEqual(did, ["drop"]));
});
