import "../../dom";

import { test } from "node:test";

import { act, fireEvent, screen } from "@testing-library/react";

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import type { CommentThread } from "../../../data/comments";
import type { CommentCalls } from "../../../viewer/comments/content";
import { comment, thread } from "../../data/comment-fixtures";

import { drawContent, field, held, refusal } from "./writes-harness";

/*
 * The focus of a keyboard reader stays in the Comments tab while its controls
 * change: over a write, into and out of a thread, and into and out of an edit.
 */
const button = (name: string) => screen.getByRole("button", { name });
const focused = () => document.activeElement;

test("the send control keeps the focus over its write, and the field takes it at the end", async () => {
  const create = held<CommentThread>();
  await drawContent({
    createCommentThread: create.call as CommentCalls["createCommentThread"],
  });
  fireEvent.change(field("Comment on Home"), { target: { value: "One" } });
  const send = button("Post comment");
  act(() => send.focus());
  fireEvent.click(send);
  assertSameElement(focused(), send);
  await act(async () => create.answer().fail(refusal("unavailable")));
  assertSameElement(focused(), send);
  assertSameElement(button("Try again"), send);
  fireEvent.click(send);
  await act(async () => create.answer().ok(thread()));
  assertSameElement(focused(), field("Comment on Home"));
});

test("a row hands the focus to the way back, which hands it to the row", async () => {
  const opened = thread({ id: "t" });
  const page = await drawContent(
    {},
    {
      list: { status: "ready", value: [opened] },
      row: {
        href: () => "/",
        open: () =>
          page.change({
            open: {
              thread: opened,
              onBack: () => page.change({ open: undefined }),
            },
          }),
      },
    },
  );
  const row = screen.getByRole("link");
  act(() => row.focus());
  fireEvent.click(row);
  assertSameElement(focused(), button("Comments"));
  fireEvent.click(button("Comments"));
  assertSameElement(focused(), screen.getByRole("link"));
});

test("a thread that the reader did not open from the list takes no focus", async () => {
  const page = await drawContent({}, {});
  page.change({
    open: { thread: thread(), onBack: () => undefined },
  });
  assertSameElement(focused(), document.body);
});

test("Keep writing gives the focus to the field of the draft", async () => {
  const page = await drawContent({}, {});
  page.change({
    asked: {
      onKeep: () => page.change({ asked: undefined }),
      onDiscard: () => undefined,
    },
  });
  const keep = button("Keep writing");
  act(() => keep.focus());
  fireEvent.click(keep);
  assertSameElement(focused(), field("Comment on Home"));
});

test("Edit focuses its field, and Cancel gives the focus to the comment's menu", async () => {
  const own = comment({ id: "own", canEdit: true });
  await drawContent(
    {},
    { open: { thread: thread({ comments: [own] }), onBack: () => undefined } },
  );
  const menu = () => button("Actions for Maya Chen’s comment");
  await act(async () => {
    fireEvent.click(menu());
  });
  await act(async () => {
    fireEvent.click(screen.getByText("Edit"));
  });
  assertSameElement(focused(), field("Edit comment"));
  const cancel = button("Cancel");
  act(() => cancel.focus());
  fireEvent.click(cancel);
  assertSameElement(focused(), menu());
});
