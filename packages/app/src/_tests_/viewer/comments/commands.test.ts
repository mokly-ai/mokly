import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, renderHook, screen } from "@testing-library/react";

import type { Thread, ThreadAnchor } from "../../../data/comments";
import type {
  CommentCalls,
  NewThreadInput,
} from "../../../viewer/comments/content";
import { thread } from "../../data/comment-fixtures";

import { drawContent, field, held, refusal } from "./writes-harness";

/*
 * One command of a composer: what the reader sends keeps its request and its
 * Idempotency-Key until the server confirms it, also when the stage changes or
 * the viewer goes and comes back.
 */
const view: ThreadAnchor = {
  publicationId: "publication",
  screenPath: "app/home",
  viewport: "desktop",
  colorScheme: "light",
  part: { kind: "screen" },
};
const part: ThreadAnchor = {
  ...view,
  part: { kind: "instance", key: "key", title: "Button", instanceId: "hero" },
};
const composer = (over: Partial<NewThreadInput>): NewThreadInput => ({
  name: "Comment on Home",
  part: undefined,
  screenAnchor: () => view,
  ...over,
});

async function refusedPost() {
  const create = held<Thread>();
  const page = await drawContent({
    createThread: create.call as CommentCalls["createThread"],
  });
  fireEvent.change(field("Comment on Home"), { target: { value: "Same" } });
  fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
  return { create, ...page };
}

const fail = (create: { answer: () => { fail: (error: unknown) => void } }) =>
  act(async () => create.answer().fail(refusal("unavailable")));

test("Try again sends the first request with its key, also after the stage changed its scheme", async () => {
  const { create, change } = await refusedPost();
  await fail(create);
  change({
    newThread: composer({
      screenAnchor: () => ({ ...view, colorScheme: "dark" }),
    }),
  });
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  assert.deepEqual(create.sent[1], create.sent[0]);
});

test("the same text on another part is a new command with a new key", async () => {
  const { create, change } = await refusedPost();
  await fail(create);
  change({ newThread: composer({ part }) });
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  assert.notEqual(create.sent[0][2], create.sent[1][2]);
  assert.deepEqual(create.sent[1][1], { anchor: part, body: "Same" });
});

test("a post outlives the viewer: the composer that comes back shows it, and its refusal keeps the key", async () => {
  const { create, leave, enter } = await refusedPost();
  leave();
  enter();
  assert.ok(screen.getByText("Posting the comment…"));
  assert.equal(field("Comment on Home").value, "Same");
  await fail(create);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  assert.deepEqual(create.sent[1], create.sent[0]);
  await act(async () => create.answer().ok(thread({ id: "made" })));
  assert.equal(field("Comment on Home").value, "");
});

test("a post waits until the picked part is known", async () => {
  const { create, change } = await refusedPost();
  await fail(create);
  change({ newThread: composer({ part, waiting: true }) });
  fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
  assert.equal(create.sent.length, 1);
});

test("a post still runs for the composer that comes back, and sends once", async () => {
  const { useCommands } = await import("../../../viewer/comments/commands");
  const sent: string[] = [];
  let confirm: () => void = () => undefined;
  const { result } = renderHook(() => useCommands("scope"));
  const command = {
    intent: "text",
    work: (key: string) =>
      new Promise<void>((done) => {
        sent.push(key);
        confirm = done;
      }),
    done: () => sent.push("done"),
  };
  act(() => result.current.send("new", command));
  assert.equal(result.current.write("new", true).working, true);
  assert.equal(result.current.write("another", true).working, false);
  act(() => result.current.send("new", command));
  assert.equal(sent.length, 1);
  await act(async () => confirm());
  assert.equal(sent[1], "done");
  assert.equal(result.current.write("new", true).working, false);
});

test("another screen forgets a refused command", async () => {
  const { useCommands } = await import("../../../viewer/comments/commands");
  const refused = {
    intent: "text",
    work: async () => {
      throw refusal("unavailable");
    },
    done: () => undefined,
  };
  const { result, rerender } = renderHook(({ scope }) => useCommands(scope), {
    initialProps: { scope: "one" },
  });
  await act(async () => result.current.send("new", refused));
  assert.ok(result.current.write("new", true).error);
  rerender({ scope: "two" });
  rerender({ scope: "one" });
  assert.equal(result.current.write("new", true).error, undefined);
});
