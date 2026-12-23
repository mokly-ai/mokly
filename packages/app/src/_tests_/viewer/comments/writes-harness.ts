import "../../dom";

import { registerHooks } from "node:module";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { render, screen } from "@testing-library/react";
import { createElement, useState } from "react";

import { ApiError } from "../../../api/errors";
import type { ApiReason } from "../../../api/reasons";
import type { Thread } from "../../../data/comments";
import type {
  CommentCalls,
  CommentsContentProps,
} from "../../../viewer/comments/content";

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

export const field = (name: string) =>
  screen.getByRole("textbox", { name }) as HTMLTextAreaElement;
