import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createElement } from "react";

import type {
  AgentFileDiff,
  AgentSessionEvent,
} from "../../../data/agent-sessions";

/*
 * The diff that a changed file's chip opens under its turn, in a DOM: each
 * press that opens a chip reads the file's diff, and a press on another chip
 * or on the pressed chip drops the answer of the read that runs, so a late
 * answer never shows under another file. Expo Router resolves to the press
 * doubles, and `@mokly/ui`, which exports only its ES modules, to them.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    if (specifier.startsWith("@mokly/ui/"))
      return next(specifier, {
        ...context,
        conditions: [...context.conditions, "import"],
      });
    return next(specifier, context);
  },
});

const createdAt = "2026-12-11T09:00:00Z";

/** A finished turn that changed a screen and a binary image. */
const events: AgentSessionEvent[] = JSON.parse(
  JSON.stringify([
    {
      kind: "turn",
      sequence: 1,
      createdAt,
      turnId: "t1",
      model: "opus",
      effort: "high",
      messageIds: [],
    },
    {
      kind: "turn-end",
      sequence: 2,
      createdAt,
      turnId: "t1",
      thread: null,
      state: "finished",
      cause: null,
      durationMs: 46_000,
      files: [
        {
          path: "src/home.tsx",
          previousPath: null,
          change: "modified",
          added: 1,
          removed: 0,
        },
        {
          path: "public/hero.png",
          previousPath: null,
          change: "modified",
          added: 0,
          removed: 0,
        },
      ],
      omittedFileCount: 0,
      filesUnavailable: false,
      error: null,
      endReason: null,
    },
  ]),
);

/** The runner's diff of the screen, with one added line. */
const homeDiff: AgentFileDiff = {
  result: "diff",
  path: "src/home.tsx",
  baseBranch: "main",
  binary: false,
  patch: "@@ -1 +1,2 @@\n <Hero />\n+<Button />\n",
};

/** The log, whose diff reads wait until the test answers them. */
async function drawLog() {
  const reads: [string, PromiseWithResolvers<AgentFileDiff>][] = [];
  const { SessionLog } = await import("../../../viewer/agent/log");
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(SessionLog, {
        events,
        readerId: "reader",
        onRetry: undefined,
        readDiff: (turnId: string, index: number) => {
          const read = Promise.withResolvers<AgentFileDiff>();
          reads.push([`${turnId}/${index}`, read]);
          return read.promise;
        },
      }),
    }),
  );
  return reads;
}

/** Press a chip by its name, as the reader does. */
function press(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

/** Answer one read, and let the log draw the answer. */
async function answer(
  read: PromiseWithResolvers<AgentFileDiff> | undefined,
  diff: AgentFileDiff,
): Promise<void> {
  await act(async () => {
    read?.resolve(diff);
    await read?.promise;
  });
}

/** The text of each diff under the turn, by the path that names it. */
function diffs(): [string | null, string | null][] {
  const log = screen.getByRole("region", { name: "Conversation" });
  return within(log)
    .queryAllByRole("region")
    .map((region) => [region.getAttribute("aria-label"), region.textContent]);
}

// Catches the late answer of an earlier read drawn under another file's
// chip, or under a closed chip, and a press that shows a diff without
// reading it again.
test("a press on another chip or on the pressed chip drops the answer of the read that runs, and each press that opens a chip reads its diff", async () => {
  const reads = await drawLog();
  press("home.tsx, 1 added, 0 removed");
  assert.deepEqual(diffs(), [
    ["src/home.tsx", "src/home.tsxReading the diff…"],
  ]);
  press("hero.png");
  await answer(reads[0]?.[1], homeDiff);
  assert.deepEqual(diffs(), [
    ["public/hero.png", "public/hero.pngReading the diff…"],
  ]);
  await answer(reads[1]?.[1], { ...homeDiff, binary: true });
  assert.deepEqual(diffs(), [
    ["public/hero.png", "public/hero.pngThis is a binary file."],
  ]);
  press("hero.png");
  assert.deepEqual(diffs(), []);
  press("home.tsx, 1 added, 0 removed");
  press("home.tsx, 1 added, 0 removed");
  await answer(reads[2]?.[1], homeDiff);
  assert.deepEqual(diffs(), []);
  assert.deepEqual(
    reads.map(([read]) => read),
    ["t1/0", "t1/1", "t1/0"],
  );
});
