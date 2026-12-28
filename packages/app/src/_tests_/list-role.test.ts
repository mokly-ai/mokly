import "./dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import type { ReactElement } from "react";

import { thread } from "./data/comment-fixtures";
import { build } from "./viewer/build-fixtures";

/*
 * The app's own lists without markers. Safari exposes such a list as a group
 * unless the list states its role, so a reader loses the list and its count.
 */
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return {
        url: new URL("./press-doubles.ts", import.meta.url).href,
        shortCircuit: true,
      };
    return next(specifier, context);
  },
});

const now = Date.parse("2026-12-22T11:00:00Z");

test("each list without markers states its list role, which Safari drops", async () => {
  const { SetupProgress } = await import("../screens/account/setup-progress");
  const { BuildSteps } = await import("../viewer/build-output");
  const { ThreadList, WaitingList } = await import("../viewer/comments/list");
  const { ThreadComments } = await import("../viewer/comments/thread");
  const nothing = () => undefined;
  const lists: Readonly<Record<string, ReactElement>> = {
    "the setup steps": createElement(SetupProgress, { step: 1 }),
    "the build steps": createElement(BuildSteps, { build: build() }),
    "the threads": createElement(ThreadList, {
      threads: [thread()],
      places: () => "exact" as const,
      row: { href: (id) => "/viewer?thread=" + id, open: nothing },
      now,
    }),
    "the threads while their read runs": createElement(WaitingList),
    "the comments of a thread": createElement(ThreadComments, {
      thread: thread(),
      changes: {
        changing: undefined,
        editor: undefined,
        onEdit: nothing,
        onDelete: nothing,
        readOnly: false,
      },
      now,
    }),
  };
  // Testing Library finds a list with or without the attribute, so the test
  // reads the attribute.
  for (const [name, list] of Object.entries(lists)) {
    const { container } = render(
      createElement(SharedUiThemeProvider, {
        theme: paletteUiTheme("light"),
        children: list,
      }),
    );
    assert.deepEqual(
      Array.from(container.querySelectorAll("ul, ol"), (element) =>
        element.getAttribute("role"),
      ),
      ["list"],
      name,
    );
    cleanup();
  }
});
