import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { cleanup, fireEvent, screen } from "@testing-library/react";

import type { AgentChoice } from "../../../data/agent-models";

import {
  drawPane,
  failed,
  favouritesAnswer,
  held,
  member,
  paneRoutes,
  settle,
} from "./favourites-fixture";

/*
 * A save of the favourites belongs to the signed-in member, not to one
 * opening of the Agents pane: while it runs, the pressed control keeps its
 * place with its working word, the other controls of the section are off,
 * and a screen reader hears the operation once, also in a pane that opens
 * again; and a save that fails after the pane closed shows its failure when
 * the pane opens again. Expo Router resolves to the press doubles, and
 * `@mokly/ui` through its `import` condition.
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

const opusHigh: AgentChoice = {
  agent: "claude",
  model: "claude-opus-5-5",
  effort: "high",
};
const solHigh: AgentChoice = {
  agent: "codex",
  model: "gpt-6.2-sol",
  effort: "high",
};

/** A button's name, as a screen reader hears it. */
function nameOf(button: HTMLElement): string {
  return button.getAttribute("aria-label") ?? button.textContent ?? "";
}

/**
 * What the section shows: the rows' pickers, the busy controls, the controls
 * that are off, the operation that a screen reader hears, and the cause of a
 * failure. The sortable list's own announcements of a drag are the package's,
 * in a region of the page that outlives a test, so the operation is read from
 * the pending names alone.
 */
function section() {
  const buttons = screen.queryAllByRole("button");
  return {
    rows: screen
      .queryAllByRole("button", { name: /^Model and effort: / })
      .map(nameOf),
    busy: buttons
      .filter((button) => button.getAttribute("aria-busy") === "true")
      .map(nameOf),
    off: buttons
      .filter((button) => button.getAttribute("aria-disabled") === "true")
      .map(nameOf),
    heard: [...document.querySelectorAll(".fo-pending-label")].map(
      (line) => `${line.getAttribute("role")}: ${line.textContent}`,
    ),
    cause: screen.queryByRole("alert")?.textContent,
  };
}

/** Press the buttons of a name, and let what they started answer. */
function press(name: string): Promise<void> {
  return settle(() =>
    screen
      .queryAllByRole("button", { name })
      .forEach((button) => fireEvent.click(button)),
  );
}

test("while a removal saves, its × says Removing… beside the greyed row, the other controls are off, and a screen reader hears the removal once", async (t) => {
  t.after(cleanup);
  const save = held();
  paneRoutes(t, {
    favourites: favouritesAnswer([opusHigh, solHigh]),
    save: () => save.answer(),
  });
  await drawPane();
  await press("Remove GPT-6.2 Sol High");
  assert.deepEqual(section(), {
    rows: [
      "Model and effort: Opus 5.5, High",
      "Model and effort: GPT-6.2 Sol, High",
    ],
    busy: ["Removing…"],
    off: [
      "Add a favourite",
      "Model and effort: Opus 5.5, High",
      "Remove Opus 5.5 High",
      "Model and effort: GPT-6.2 Sol, High",
    ],
    heard: ["status: Removing GPT-6.2 Sol High…"],
    cause: undefined,
  });
  assert.equal(
    screen.queryAllByRole("button", { name: /^Reorder / }).length,
    0,
  );
  await settle(() => save.end(Response.json({ favourites: [opusHigh] })));
  assert.deepEqual(section(), {
    rows: ["Model and effort: Opus 5.5, High"],
    busy: [],
    off: [],
    heard: [],
    cause: undefined,
  });
});

test("while a move saves, the moved row stays in its new place with Saving…, its handle keeps the focus and refuses a move, the other handles are off, and a screen reader hears the move once", async (t) => {
  t.after(cleanup);
  const save = held();
  const { saves } = paneRoutes(t, {
    favourites: favouritesAnswer([opusHigh, solHigh]),
    save: () => save.answer(),
  });
  await drawPane();
  const handle = screen.getByRole("button", { name: "Reorder Opus 5.5 High" });
  handle.focus();
  const move = (key: string) =>
    settle(() => {
      fireEvent.keyDown(handle, { key: " " });
      fireEvent.keyDown(handle, { key });
      fireEvent.keyDown(handle, { key: " " });
    });
  /** The handles that a reader can reach, and the focused element's name. */
  const handles = () => ({
    handles: screen.queryAllByRole("button", { name: /^Reorder / }).map(nameOf),
    focused: document.activeElement?.getAttribute("aria-label"),
  });
  await move("ArrowDown");
  // A second move while the save runs saves nothing.
  await move("ArrowUp");
  assert.deepEqual(
    {
      ...section(),
      ...handles(),
      word: screen.queryAllByText("Saving…").length,
      saves: saves.length,
    },
    {
      rows: [
        "Model and effort: GPT-6.2 Sol, High",
        "Model and effort: Opus 5.5, High",
      ],
      busy: [],
      off: [
        "Add a favourite",
        "Model and effort: GPT-6.2 Sol, High",
        "Remove GPT-6.2 Sol High",
        "Model and effort: Opus 5.5, High",
        "Remove Opus 5.5 High",
      ],
      heard: ["status: Moving Opus 5.5 High…"],
      cause: undefined,
      handles: ["Reorder Opus 5.5 High"],
      focused: "Reorder Opus 5.5 High",
      word: 1,
      saves: 1,
    },
  );
  await settle(() =>
    save.end(Response.json({ favourites: [solHigh, opusHigh] })),
  );
  assert.deepEqual(handles(), {
    handles: ["Reorder GPT-6.2 Sol High", "Reorder Opus 5.5 High"],
    focused: "Reorder Opus 5.5 High",
  });
});

test("a pane that opens again while a save runs shows that save, takes no change until it ends, and then saves the later change", async (t) => {
  t.after(cleanup);
  const first = held();
  const { saves } = paneRoutes(t, {
    favourites: favouritesAnswer([opusHigh, solHigh]),
    save: (body) => (saves.length === 1 ? first.answer() : Response.json(body)),
  });
  const cal = member();
  const close = await drawPane(cal);
  await press("Remove GPT-6.2 Sol High");
  close();
  await drawPane(cal);
  const reopened = section();
  await press("Remove Opus 5.5 High");
  const sentWhileSaving = saves.length;
  await settle(() => first.end(Response.json({ favourites: [opusHigh] })));
  const answered = section().rows;
  await press("Remove Opus 5.5 High");
  assert.deepEqual(
    { reopened, sentWhileSaving, answered, saves, after: section().rows },
    {
      reopened: {
        rows: [
          "Model and effort: Opus 5.5, High",
          "Model and effort: GPT-6.2 Sol, High",
        ],
        busy: ["Removing…"],
        off: [
          "Add a favourite",
          "Model and effort: Opus 5.5, High",
          "Remove Opus 5.5 High",
          "Model and effort: GPT-6.2 Sol, High",
        ],
        heard: ["status: Removing GPT-6.2 Sol High…"],
        cause: undefined,
      },
      sentWhileSaving: 1,
      answered: ["Model and effort: Opus 5.5, High"],
      saves: [{ favourites: [opusHigh] }, { favourites: [] }],
      after: [],
    },
  );
});

test("a save that fails after the pane closed shows its cause when the pane opens again", async (t) => {
  t.after(cleanup);
  const save = held();
  paneRoutes(t, {
    favourites: favouritesAnswer([opusHigh, solHigh]),
    save: () => save.answer(),
  });
  const cal = member();
  const close = await drawPane(cal);
  await press("Remove GPT-6.2 Sol High");
  close();
  await settle(() => save.end(failed("unavailable")));
  await drawPane(cal);
  assert.deepEqual(section(), {
    rows: [
      "Model and effort: Opus 5.5, High",
      "Model and effort: GPT-6.2 Sol, High",
    ],
    busy: [],
    off: [],
    heard: [],
    cause: "The change wasn’t saved. Try again.",
  });
});
