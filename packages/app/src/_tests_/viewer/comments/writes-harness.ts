import "../../dom";

import { registerHooks } from "node:module";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, render, screen } from "@testing-library/react";
import { createElement, useState } from "react";

import { ApiError } from "../../../api/errors";
import type { ApiReason } from "../../../api/reasons";
import type { CommentThread } from "../../../data/comments";
import type {
  CommentCalls,
  CommentsContentProps,
} from "../../../viewer/comments/content";
import { threadScope } from "../../data/comment-fixtures";

/*
 * The Comments tab in a DOM, with calls that the test answers by hand.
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

export function refusal(reason: ApiReason, status = 503) {
  return new ApiError({
    code: "unavailable",
    reason,
    message: "Refused",
    requestId: "request-9",
    status,
  });
}

/** A call that the test answers by hand, and what it was sent. */
export function held<T>() {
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

export async function drawContent(
  calls: Partial<CommentCalls>,
  over: Partial<CommentsContentProps> = {},
) {
  const { CommentsContent } = await import("../../../viewer/comments/content");
  const { useCommands } = await import("../../../viewer/comments/commands");
  const { useDrafts } = await import("../../../viewer/comments/drafts");
  const scope = globalThis.crypto.randomUUID();
  const did: string[] = [];
  let change: (next: Partial<CommentsContentProps>) => void = () => undefined;
  const unused = async () => {
    throw new Error("not called");
  };
  function Host() {
    const [now, set] = useState(over);
    change = (next) => set((known) => ({ ...known, ...next }));
    const commands = useCommands(scope);
    const drafts = useDrafts(scope);
    const props: CommentsContentProps = {
      projectId: "project",
      reference: threadScope.reference,
      list: { status: "ready", value: [] },
      watch: {
        put: (made: CommentThread) => did.push("put " + made.id),
        startComment: (id) => async () => {
          did.push("put comment " + id);
        },
        refreshThread: async (id) => {
          did.push("read " + id);
          return undefined;
        },
      },
      filter: "open",
      onFilter: () => undefined,
      open: undefined,
      places: () => "exact",
      row: { href: () => "/", open: () => undefined },
      retry: () => undefined,
      now: Date.parse("2026-12-22T11:00:00Z"),
      drafts,
      commands,
      readOnly: null,
      canComment: true,
      newThread: {
        name: "Comment on Home",
        part: undefined,
        screenAnchor: () => ({
          commit: "a".repeat(40),
          screenPath: "app/home",
          viewport: "desktop",
          colorScheme: "light",
          part: { kind: "screen" },
        }),
      },
      calls: {
        createCommentThread: unused,
        replyToCommentThread: unused,
        setCommentThreadState: unused,
        editComment: unused,
        deleteComment: unused,
        ...calls,
      },
      ...now,
    };
    return createElement(CommentsContent, props);
  }
  const view = () =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(Host),
    });
  const drawn = render(view());
  return {
    did,
    change: (next: Partial<CommentsContentProps>) => act(() => change(next)),
    /** Take the viewer away, and draw it again. */
    leave: drawn.unmount,
    enter: () => render(view()),
  };
}

export const field = (name: string) =>
  screen.getByRole("textbox", { name }) as HTMLTextAreaElement;
