import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { createElement, useState } from "react";

import { ApiError } from "../../../api/errors";
import type { ApiReason } from "../../../api/reasons";
import type { Thread } from "../../../data/comments";
import type {
  CommentCalls,
  CommentsContentProps,
} from "../../../viewer/comments/content";
import { comment, thread } from "../../data/comment-fixtures";

/*
 * The writes of the Comments tab in a DOM: a post and a reply keep the text
 * until the server confirms them, a refused write keeps the draft and sends
 * the same command again with the same Idempotency-Key, and a version
 * conflict reads the thread again.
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

function refusal(reason: ApiReason, status = 503) {
  return new ApiError({
    code: "unavailable",
    reason,
    message: "Refused",
    requestId: "request-9",
    status,
  });
}

/** A call that the test answers by hand, and what it was sent. */
function held<T>() {
  const sent: unknown[][] = [];
  let settle: { ok: (value: T) => void; fail: (error: unknown) => void } = {
    ok: () => undefined,
    fail: () => undefined,
  };
  const call = (...args: unknown[]) =>
    new Promise<T>((ok, fail) => {
      sent.push(args);
      settle = { ok, fail };
    });
  return { sent, call, answer: () => settle };
}

async function drawContent(
  calls: Partial<CommentCalls>,
  over: Partial<CommentsContentProps> = {},
) {
  const { CommentsContent } = await import("../../../viewer/comments/content");
  const { useCommands } = await import("../../../viewer/comments/commands");
  const did: string[] = [];
  const unused = async () => {
    throw new Error("not called");
  };
  function Host() {
    const commands = useCommands("scope");
    const [texts, setTexts] = useState<Record<string, string>>({});
    const props: CommentsContentProps = {
      projectId: "project",
      list: { status: "ready", value: [] },
      watch: {
        put: (made: Thread) => did.push("put " + made.id),
        putComment: async (id) => {
          did.push("put comment " + id);
        },
        refreshThread: async (id) => {
          did.push("read " + id);
        },
      },
      filter: "open",
      onFilter: () => undefined,
      open: undefined,
      places: () => "exact",
      row: { href: () => "/", open: () => undefined },
      retry: () => undefined,
      now: Date.parse("2026-12-22T11:00:00Z"),
      drafts: {
        text: (target) => texts[target] ?? "",
        set: (target, text) =>
          setTexts((current) => ({ ...current, [target]: text })),
        unsent: false,
        clear: () => setTexts({}),
      },
      commands,
      readOnly: null,
      canComment: true,
      newThread: {
        name: "Comment on Home",
        anchor: () => ({
          publicationId: "publication",
          screenPath: "app/home",
          viewport: "desktop",
          colorScheme: "light",
          part: { kind: "screen" },
        }),
      },
      calls: {
        createThread: unused,
        replyToThread: unused,
        setThreadState: unused,
        editComment: unused,
        deleteComment: unused,
        ...calls,
      },
      ...over,
    };
    return createElement(CommentsContent, props);
  }
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(Host),
    }),
  );
  return did;
}

const field = (name: string) =>
  screen.getByRole("textbox", { name }) as HTMLTextAreaElement;

test("a post keeps its text while it runs, and a refusal keeps the draft and sends the same key again", async () => {
  const create = held<Thread>();
  const did = await drawContent({
    createThread: create.call as CommentCalls["createThread"],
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
    anchor: {
      publicationId: "publication",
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
  const create = held<Thread>();
  await drawContent({
    createThread: create.call as CommentCalls["createThread"],
  });
  for (const text of ["One", "Two"]) {
    fireEvent.change(field("Comment on Home"), { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
    await act(async () => create.answer().ok(thread({ id: text })));
  }
  assert.notEqual(create.sent[0][2], create.sent[1][2]);
});

test("an edit that meets a version conflict reads the thread again and keeps the reader's text", async () => {
  const own = comment({ id: "own", canEdit: true, canDelete: true });
  const edit = held<never>();
  const did = await drawContent(
    { editComment: edit.call as CommentCalls["editComment"] },
    {
      open: {
        thread: thread({ id: "t", comments: [own] }),
        onBack: () => undefined,
      },
    },
  );
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Actions for Maya Chen’s comment" }),
    );
  });
  await act(async () => {
    fireEvent.click(screen.getByText("Edit"));
  });
  fireEvent.change(field("Edit comment"), { target: { value: "Wider" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await act(async () => edit.answer().fail(refusal("version-conflict", 409)));
  assert.deepEqual(did, ["read t"]);
  assert.equal(field("Edit comment").value, "Wider");
  assert.ok(
    screen.getByText("This thread changed. Check your text, then save again."),
  );
});

test("a resolve that meets a version conflict shows the thread as it now is, with no failure", async () => {
  const resolve = held<Thread>();
  const did = await drawContent(
    { setThreadState: resolve.call as CommentCalls["setThreadState"] },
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
  assert.equal(screen.queryByRole("alert"), null);
});

test("the same text on another part is a new command with a new key", async () => {
  const create = held<Thread>();
  let scheme: "light" | "dark" = "light";
  await drawContent(
    { createThread: create.call as CommentCalls["createThread"] },
    {
      newThread: {
        name: "Comment on Home",
        anchor: () => ({
          publicationId: "publication",
          screenPath: "app/home",
          viewport: "desktop",
          colorScheme: scheme,
          part: { kind: "screen" },
        }),
      },
    },
  );
  fireEvent.change(field("Comment on Home"), { target: { value: "Same" } });
  fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
  await act(async () => create.answer().fail(refusal("unavailable")));
  scheme = "dark";
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  assert.notEqual(create.sent[0][2], create.sent[1][2]);
});

test("a post still runs for the composer that comes back, and sends once", async () => {
  const { useCommands } = await import("../../../viewer/comments/commands");
  const sent: string[] = [];
  let confirm: () => void = () => undefined;
  const { result } = renderHook(() => useCommands("scope"));
  const command = {
    request: "text",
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

test("an unsent edit is a draft, which opens the edit again with its text", async () => {
  const own = comment({ id: "own", canEdit: true });
  const texts: Record<string, string> = { "edit:own": "Half an edit" };
  await drawContent(
    {},
    {
      open: {
        thread: thread({ id: "t", comments: [own] }),
        onBack: () => undefined,
      },
      drafts: {
        text: (target) => texts[target] ?? "",
        set: (target, text) => {
          texts[target] = text;
        },
        unsent: true,
        clear: () => undefined,
      },
    },
  );
  assert.equal(field("Edit comment").value, "Half an edit");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  assert.equal(texts["edit:own"], "");
  assert.equal(screen.queryByRole("textbox", { name: "Edit comment" }), null);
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
