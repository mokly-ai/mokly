import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createElement } from "react";

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import { ApiError } from "../../../api/errors";
import type { CommentThread } from "../../../data/comments";
import type { CommentsTabProps } from "../../../viewer/comments/tab";
import { comment, thread } from "../../data/comment-fixtures";

/*
 * The Comments tab in a DOM, as the drawings `comments`, `comments/resolved`,
 * `comments/thread` and `comments/thread/deleted` draw it: the filter with
 * its counts, the rows as links, the list's wait, its empty states and its
 * failed read, and one open thread in the list's place.
 */
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return {
        url: new URL("../../press-doubles.ts", import.meta.url).href,
        shortCircuit: true,
      };
    return next(specifier, context);
  },
});

const now = Date.parse("2026-12-22T11:00:00Z");
const open = thread({
  id: "open",
  comments: [
    comment(),
    comment({
      id: "reply",
      authorId: "alex",
      authorName: "Alex Kim",
      body: "Yes, it can.",
    }),
  ],
});
const resolved = thread({
  id: "resolved",
  state: "resolved",
  authorId: "sam",
  authorName: "Sam Lee",
  comments: [comment({ id: "gone", deleted: true, body: "", authorId: null })],
});

async function drawTab(over: Partial<CommentsTabProps> = {}) {
  const { CommentsTab } = await import("../../../viewer/comments/tab");
  const asked = { opened: [] as string[], retries: 0, back: 0 };
  const props: CommentsTabProps = {
    list: { status: "ready", value: [open, resolved] },
    filter: "open",
    onFilter: () => undefined,
    open: undefined,
    places: () => "exact",
    row: {
      href: (id) => "/viewer?thread=" + id,
      open: (id) => asked.opened.push(id),
    },
    retry: () => {
      asked.retries += 1;
    },
    foot: undefined,
    now,
    ...over,
  };
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(CommentsTab, props),
    }),
  );
  return asked;
}

test("the filter counts each state, and the list shows the open threads as links", async () => {
  const asked = await drawTab();
  const choices = within(
    screen.getByRole("group", { name: "Show" }),
  ).getAllByRole("button");
  assert.deepEqual(
    choices.map((choice) => choice.textContent),
    ["Open1", "Resolved1", "All2"],
  );
  assert.equal(choices[0].getAttribute("aria-current"), "true");
  const row = screen.getByRole("link");
  assert.equal(row.getAttribute("href"), "/viewer?thread=open");
  assert.match(row.textContent ?? "", /Maya Chen2hCould it fill the width\?/);
  assert.match(row.textContent ?? "", /Whole screenAK1 reply$/);
  fireEvent.click(row);
  assert.deepEqual(asked.opened, ["open"]);
});

test("a deleted first comment shows Comment deleted, and the row still names the author", async () => {
  await drawTab({ filter: "resolved" });
  const row = screen.getByRole("link");
  assert.match(row.textContent ?? "", /^SLSam Lee/);
  assert.match(row.textContent ?? "", /Comment deleted/);
});

test("the list's wait, its empty states and its failed read", async () => {
  await drawTab({ list: { status: "loading" } });
  assert.ok(screen.getByText("Reading comments…"));
  document.body.replaceChildren();
  await drawTab({ list: { status: "ready", value: [] } });
  assert.ok(screen.getByText("No comments yet"));
  document.body.replaceChildren();
  await drawTab({ list: { status: "ready", value: [resolved] } });
  assert.ok(screen.getByText("No open comments"));
  document.body.replaceChildren();
  const asked = await drawTab({
    list: {
      status: "error",
      error: new ApiError({
        code: "unavailable",
        reason: "unavailable",
        message: "Down",
        requestId: "request-7",
        status: 503,
      }),
    },
  });
  assert.equal(
    screen.getByRole("alert").querySelector(".fo-state-title")?.textContent,
    "Comments couldn’t load",
  );
  assert.ok(screen.getByText("request-7"));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  assert.equal(asked.retries, 1);
});

test("an open thread stands in the list's place, oldest comment first, with the way back", async () => {
  const shown: CommentThread = {
    ...open,
    comments: [
      comment({ id: "first", deleted: true, body: "" }),
      ...open.comments.slice(1),
    ],
  };
  const asked = await drawTab({
    open: {
      thread: shown,
      onBack: () => {
        asked.back += 1;
      },
      changes: {
        changing: undefined,
        editor: undefined,
        onEdit: () => undefined,
        onDelete: () => undefined,
        readOnly: false,
      },
    },
  });
  assertSameElement(screen.queryByRole("radiogroup"), null);
  assert.equal(screen.getByRole("heading").textContent, "Whole screen");
  const comments = [...document.querySelectorAll(".comment")].map(
    (item) => item.textContent,
  );
  assert.deepEqual(comments, ["Comment deleted", "AKAlex Kim2hYes, it can."]);
  fireEvent.click(screen.getByRole("button", { name: "Comments" }));
  assert.equal(asked.back, 1);
});
