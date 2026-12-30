import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, renderHook, screen } from "@testing-library/react";

import type {
  CommentThread,
  CommentThreadAnchor,
} from "../../../data/comments";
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
const view: CommentThreadAnchor = {
  commit: "a".repeat(40),
  screenPath: "app/home",
  viewport: "desktop",
  colorScheme: "light",
  part: { kind: "screen" },
};
const part: CommentThreadAnchor = {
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
  const create = held<CommentThread>();
  const page = await drawContent({
    createCommentThread: create.call as CommentCalls["createCommentThread"],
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
  assert.deepEqual(create.sent[1][1], {
    reference: { kind: "branch", name: "cal/hero" },
    anchor: part,
    body: "Same",
  });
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

const refused = {
  intent: "text",
  work: async () => {
    throw refusal("unavailable");
  },
  done: () => undefined,
};

async function drawScopes() {
  const { useCommands } = await import("../../../viewer/comments/commands");
  const { useDrafts } = await import("../../../viewer/comments/drafts");
  return renderHook(
    ({ scope }) => ({ commands: useCommands(scope), drafts: useDrafts(scope) }),
    { initialProps: { scope: "first" } },
  );
}

test("a refused command stays with its draft while the viewer loads, and goes with it", async () => {
  const { result, rerender } = await drawScopes();
  const error = () => result.current.commands.write("new", true).error;
  act(() => result.current.drafts.set("new", "text"));
  await act(async () => result.current.commands.send("new", refused));
  rerender({ scope: "loading" });
  rerender({ scope: "first" });
  assert.equal(result.current.drafts.text("new"), "text");
  assert.ok(error());
  act(() => result.current.drafts.clear());
  assert.equal(error(), undefined);
  await act(async () => result.current.commands.send("new", refused));
  rerender({ scope: "second" });
  act(() => result.current.drafts.set("new", "other"));
  rerender({ scope: "first" });
  assert.equal(error(), undefined);
});

test("a post that ends while the viewer loads clears its draft, and never a later one", async () => {
  const { result, rerender } = await drawScopes();
  const post = held<void>();
  const send = () =>
    result.current.commands.send("new", {
      intent: "text",
      work: () => post.call(),
      done: () => result.current.drafts.set("new", ""),
    });
  act(() => result.current.drafts.set("new", "text"));
  act(send);
  rerender({ scope: "loading" });
  await act(async () => post.answer().ok());
  rerender({ scope: "first" });
  assert.equal(result.current.commands.write("new", true).working, false);
  act(send);
  act(() => result.current.drafts.clear());
  act(() => result.current.drafts.set("new", "later"));
  await act(async () => post.answer().ok());
  assert.equal(result.current.drafts.text("new"), "later");
});
