import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, screen } from "@testing-library/react";

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import type { CommentThread } from "../../../data/comments";
import type { CommentCalls } from "../../../viewer/comments/content";
import { comment, thread } from "../../data/comment-fixtures";

import { drawContent, field, held, refusal } from "./writes-harness";

/*
 * The writes of the Comments tab in a DOM: a post and a reply keep the text
 * until the server confirms them, a refused write keeps the draft and sends
 * the same command again with the same Idempotency-Key, and a version
 * conflict reads the thread again.
 */
test("a post keeps its text while it runs, and a refusal keeps the draft and sends the same key again", async () => {
  const create = held<CommentThread>();
  const { did } = await drawContent({
    createCommentThread: create.call as CommentCalls["createCommentThread"],
  });
  fireEvent.change(field("Comment on Home"), {
    target: { value: "Make it wider" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
  assert.equal(field("Comment on Home").value, "Make it wider");
  assert.ok(screen.getByText("Posting the comment…"));
  await act(async () => create.answer().fail(refusal("unavailable")));
  assert.equal(field("Comment on Home").value, "Make it wider");
  assert.ok(screen.getByRole("alert"));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  const [first, second] = create.sent;
  assert.deepEqual(first[1], {
    reference: { kind: "branch", name: "cal/hero" },
    anchor: {
      commit: "a".repeat(40),
      screenPath: "app/home",
      viewport: "desktop",
      colorScheme: "light",
      part: { kind: "screen" },
    },
    body: "Make it wider",
  });
  assert.equal(typeof first[2], "string");
  assert.equal(second[2], first[2]);
  await act(async () => create.answer().ok(thread({ id: "made" })));
  assert.equal(field("Comment on Home").value, "");
  assert.deepEqual(did, ["put made"]);
});

test("a new post after a confirmed one takes a new key", async () => {
  const create = held<CommentThread>();
  await drawContent({
    createCommentThread: create.call as CommentCalls["createCommentThread"],
  });
  for (const text of ["One", "Two"]) {
    fireEvent.change(field("Comment on Home"), { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
    await act(async () => create.answer().ok(thread({ id: text })));
  }
  assert.notEqual(create.sent[0][2], create.sent[1][2]);
});

test("a resolve that meets a version conflict shows the thread as it now is, with no failure", async () => {
  const resolve = held<CommentThread>();
  const { did } = await drawContent(
    {
      setCommentThreadState:
        resolve.call as CommentCalls["setCommentThreadState"],
    },
    {
      open: {
        thread: thread({ id: "t", version: 3 }),
        onBack: () => undefined,
      },
    },
  );
  fireEvent.click(screen.getByRole("button", { name: "Resolve" }));
  assert.deepEqual(resolve.sent[0], ["t", { state: "resolved", version: 3 }]);
  await act(async () =>
    resolve.answer().fail(refusal("version-conflict", 409)),
  );
  assert.deepEqual(did, ["read t"]);
  assertSameElement(screen.queryByRole("alert"), null);
});

test("a comment without an author names its menu without one", async () => {
  await drawContent(
    {},
    {
      open: {
        thread: thread({
          comments: [
            comment({ authorId: null, authorName: null, canDelete: true }),
          ],
        }),
        onBack: () => undefined,
      },
    },
  );
  assert.ok(screen.getByRole("button", { name: "Actions for this comment" }));
});
