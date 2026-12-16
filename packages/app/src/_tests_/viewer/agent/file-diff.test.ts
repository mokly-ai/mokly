import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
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

/** A changed file of a turn, as its `turn-end` event gives it. */
type TurnFile = Extract<
  AgentSessionEvent,
  { kind: "turn-end" }
>["files"][number];

/** The screen, with one added line. */
const home: TurnFile = {
  path: "src/home.tsx",
  previousPath: null,
  change: "modified",
  added: 1,
  removed: 0,
};

/** A binary image, with no counted line. */
const hero: TurnFile = {
  path: "public/hero.png",
  previousPath: null,
  change: "modified",
  added: 0,
  removed: 0,
};

/** How a drawn turn ended: its state, its stop cause and its error code. */
interface Ending {
  state: "finished" | "stopped" | "failed";
  cause: "member" | null;
  error: string | null;
}

const finished: Ending = { state: "finished", cause: null, error: null };
const stopped: Ending = { state: "stopped", cause: "member", error: null };
const failed: Ending = { state: "failed", cause: null, error: "agent_failed" };

/** The events of one turn of 46 seconds that ended so and changed `files`. */
function turnEvents(
  ending: Ending,
  files: readonly TurnFile[],
): AgentSessionEvent[] {
  return [
    {
      kind: "turn",
      sequence: 1,
      createdAt,
      turnId: "t1",
      model: "claude-opus-5-5",
      effort: "high",
      messageIds: [],
    },
    {
      kind: "turn-end",
      sequence: 2,
      createdAt,
      turnId: "t1",
      thread: null,
      state: ending.state,
      cause: ending.cause,
      durationMs: 46_000,
      files: [...files],
      omittedFileCount: 0,
      filesUnavailable: false,
      error:
        ending.error === null
          ? null
          : { code: ending.error, message: "The agent process failed." },
      endReason: null,
    },
  ];
}

/** The runner's diff of the screen, with one added line. */
const homeDiff: AgentFileDiff = {
  result: "diff",
  path: "src/home.tsx",
  baseBranch: "main",
  binary: false,
  patch: "@@ -1 +1,2 @@\n <Hero />\n+<Button />\n",
};

/**
 * The log of `events`, by default a finished turn that changed the screen
 * and the image, whose diff reads wait until the test answers them.
 */
async function drawLog(
  events: AgentSessionEvent[] = turnEvents(finished, [home, hero]),
) {
  const reads: [string, PromiseWithResolvers<AgentFileDiff>][] = [];
  const { SessionLog } = await import("../../../viewer/agent/log");
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(SessionLog, {
        agent: "claude",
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

/** Whether `first` stands before `second` in the page. */
function before(first: Element, second: Element): boolean {
  return (
    (first.compareDocumentPosition(second) &
      Node.DOCUMENT_POSITION_FOLLOWING) !==
    0
  );
}

// Catches a stop line or a failure that ends the turn's drawing before its
// changed files, so the reader cannot open the diff of a stopped turn.
test("a stopped turn shows its stop line, then its time and the chip of its changed file, whose press opens the file's diff", async () => {
  const reads = await drawLog(turnEvents(stopped, [home]));
  const line = screen.getByText("You stopped this turn.");
  const chip = screen.getByRole("button", {
    name: "home.tsx, 1 added, 0 removed",
  });
  assert.equal(before(line, chip), true);
  assert.equal(before(line, screen.getByText("46s")), true);
  press("home.tsx, 1 added, 0 removed");
  await answer(reads[0]?.[1], homeDiff);
  assert.deepEqual(
    reads.map(([read]) => read),
    ["t1/0"],
  );
  assert.deepEqual(
    diffs().map(([path]) => path),
    ["src/home.tsx"],
  );
});

test("a failed turn shows its failure, then its time and the chip of its changed file", async () => {
  await drawLog(turnEvents(failed, [home]));
  const failure = screen.getByRole("alert");
  const chip = screen.getByRole("button", {
    name: "home.tsx, 1 added, 0 removed",
  });
  assert.equal(before(failure, chip), true);
  assert.equal(screen.queryByText("46s") !== null, true);
});

// Catches a foot drawn under every end, which gives a stopped or a failed
// turn with no changed file a time that its drawing does not show.
test("a stopped or a failed turn with no changed file shows no time, and a finished one does", async () => {
  const cases: [string, Ending, boolean][] = [
    ["stopped", stopped, false],
    ["failed", failed, false],
    ["finished", finished, true],
  ];
  for (const [name, ending, timed] of cases) {
    await drawLog(turnEvents(ending, []));
    assert.equal(screen.queryByText("46s") !== null, timed, name);
    cleanup();
  }
});
