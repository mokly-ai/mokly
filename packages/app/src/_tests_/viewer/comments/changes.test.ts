import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, screen } from "@testing-library/react";

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import type { Comment, CommentThread } from "../../../data/comments";
import type {
  CommentCalls,
  CommentsContentProps,
} from "../../../viewer/comments/content";
import { comment, thread } from "../../data/comment-fixtures";

import { drawContent, field, held, refusal } from "./writes-harness";

/*
 * The edit and the delete of a comment: each sends the version of the comment
 * that the reader saw, so a newer text is a conflict and never lost.
 */
const own = (over: Partial<Comment> = {}) =>
  comment({ id: "own", canEdit: true, canDelete: true, ...over });
const opened = (...comments: [Comment, ...Comment[]]) => ({
  open: {
    thread: thread({ id: "t", comments }),
    onBack: () => undefined,
  },
});
const newer = own({ version: 2, body: "Someone's newer text" });

async function choose(entry: string) {
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Actions for Maya Chen’s comment" }),
    );
  });
  await act(async () => {
    fireEvent.click(screen.getByText(entry));
  });
}

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

async function drawChanges() {
  const edit = held<Comment>();
  const remove = held<void>();
  const did: string[] = [];
  let answer: CommentThread | undefined = undefined;
  const watch: CommentsContentProps["watch"] = {
    put: () => undefined,
    startComment:
      (id) =>
      async ({ body }) =>
        did.push("put " + id + " " + body),
    refreshThread: async (id) => {
      did.push("read " + id);
      return answer;
    },
  };
  const page = await drawContent(
    {
      editComment: edit.call as CommentCalls["editComment"],
      deleteComment: remove.call as CommentCalls["deleteComment"],
    },
    { ...opened(own()), watch },
  );
  return {
    ...page,
    did,
    edit,
    remove,
    reads: (next: CommentThread) => {
      answer = next;
    },
  };
}

test("Save sends the version that the edit started from, also after a newer one arrived", async () => {
  const { edit, change } = await drawChanges();
  await choose("Edit");
  fireEvent.change(field("Edit comment"), { target: { value: "Wider" } });
  change(opened(newer));
  assert.equal(field("Edit comment").value, "Wider");
  press("Save");
  assert.deepEqual(edit.sent[0], ["own", { body: "Wider", version: 1 }]);
});

test("a version conflict reads the thread, keeps the reader's text, and a second Save changes the newer text", async () => {
  const { did, edit, reads } = await drawChanges();
  reads(thread({ id: "t", version: 2, comments: [newer] }));
  await choose("Edit");
  fireEvent.change(field("Edit comment"), { target: { value: "Wider" } });
  press("Save");
  await act(async () => edit.answer().fail(refusal("version-conflict", 409)));
  assert.deepEqual(did, ["read t"]);
  assert.equal(field("Edit comment").value, "Wider");
  assert.ok(
    screen.getByText(
      "This conversation changed. Check your text, then save again.",
    ),
  );
  press("Save");
  assert.deepEqual(edit.sent[1], ["own", { body: "Wider", version: 2 }]);
  await act(async () => edit.answer().ok(own({ version: 3, body: "Wider" })));
  assert.deepEqual(did, ["read t", "put t Wider"]);
  assertSameElement(
    screen.queryByRole("textbox", { name: "Edit comment" }),
    null,
  );
});

test("a conflicted edit says so again after the reader left the thread", async () => {
  const { edit, reads, leave, enter } = await drawChanges();
  reads(thread({ id: "t", version: 2, comments: [newer] }));
  await choose("Edit");
  fireEvent.change(field("Edit comment"), { target: { value: "Wider" } });
  press("Save");
  leave();
  await act(async () => edit.answer().fail(refusal("version-conflict", 409)));
  enter();
  assert.equal(field("Edit comment").value, "Wider");
  assert.ok(
    screen.getByText(
      "This conversation changed. Check your text, then save again.",
    ),
  );
  press("Save");
  assert.deepEqual(edit.sent[1], ["own", { body: "Wider", version: 2 }]);
});

test("a conflict whose read fails keeps the version, so the next Save conflicts again", async () => {
  const { edit } = await drawChanges();
  await choose("Edit");
  fireEvent.change(field("Edit comment"), { target: { value: "Wider" } });
  press("Save");
  await act(async () => edit.answer().fail(refusal("version-conflict", 409)));
  press("Save");
  assert.deepEqual(edit.sent[1], ["own", { body: "Wider", version: 1 }]);
});

test("Delete sends the version of the comment that the question showed", async () => {
  const { did, remove, change } = await drawChanges();
  await choose("Delete");
  change(opened(newer));
  press("Delete");
  assert.deepEqual(remove.sent[0], ["own", { version: 1 }]);
  await act(async () => remove.answer().fail(refusal("version-conflict", 409)));
  assert.deepEqual(did, ["read t"]);
  assertSameElement(screen.queryByText("Delete this comment?"), null);
  assert.ok(screen.getByText("Someone's newer text"));
});

test("an unsent edit is a draft, which opens again with its text, and Cancel drops it", async () => {
  const { leave, enter } = await drawChanges();
  await choose("Edit");
  fireEvent.change(field("Edit comment"), { target: { value: "Half" } });
  leave();
  const again = enter();
  assert.equal(field("Edit comment").value, "Half");
  press("Cancel");
  assertSameElement(
    screen.queryByRole("textbox", { name: "Edit comment" }),
    null,
  );
  again.unmount();
  enter();
  assertSameElement(
    screen.queryByRole("textbox", { name: "Edit comment" }),
    null,
  );
});

test("an emptied edit stays open and saves nothing", async () => {
  const { edit, leave, enter } = await drawChanges();
  await choose("Edit");
  fireEvent.change(field("Edit comment"), { target: { value: "" } });
  press("Save");
  assert.deepEqual(edit.sent, []);
  leave();
  enter();
  assert.equal(field("Edit comment").value, "");
});

test("the delete of a comment by someone else ends its edit", async () => {
  const { change } = await drawChanges();
  await choose("Edit");
  change(opened(own({ deleted: true })));
  assertSameElement(
    screen.queryByRole("textbox", { name: "Edit comment" }),
    null,
  );
  assert.ok(screen.getByText("Comment deleted"));
});
