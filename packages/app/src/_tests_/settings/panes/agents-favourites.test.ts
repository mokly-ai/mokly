import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { cleanup, fireEvent, screen, within } from "@testing-library/react";

import type { AgentChoice } from "../../../data/agent-models";

import {
  drawPane,
  failed,
  favouritesAnswer,
  paneRoutes,
  settle,
} from "./favourites-fixture";

/*
 * The Favourites section of the member's own Agents pane, in a DOM: each
 * change saves the whole list at once, Add a favourite adds at the effort
 * that the add rule gives and moves the focus to the new row, a pick that
 * adds nothing says why, a full list turns Add a favourite off, a failed
 * save keeps the saved list with its cause, and a favourite whose model left
 * the list shows greyed with its line. Expo Router resolves to the press
 * doubles, and `@mokly/ui` through its `import` condition.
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

/** The names of the rows' pickers, in their order. */
function pickers(): string[] {
  return screen
    .queryAllByRole("button", { name: /^Model and effort: / })
    .map((picker) => picker.getAttribute("aria-label") ?? "");
}

/** Open Add a favourite and pick a model in its list. */
async function add(label: string): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Add a favourite" }));
  const row = await screen.findByRole(
    "menuitem",
    { name: label },
    { timeout: 10_000 },
  );
  await settle(() => fireEvent.click(row));
}

test("× saves the list without its favourite, and the section shows the saved list without reading it again", async (t) => {
  t.after(cleanup);
  const { saves, reads } = paneRoutes(t, {
    favourites: favouritesAnswer([opusHigh, solHigh]),
  });
  await drawPane();
  assert.deepEqual(pickers(), [
    "Model and effort: Opus 5.5, High",
    "Model and effort: GPT-6.2 Sol, High",
  ]);
  await settle(() =>
    fireEvent.click(
      screen.getByRole("button", { name: "Remove Opus 5.5 High" }),
    ),
  );
  assert.deepEqual(saves, [{ favourites: [solHigh] }]);
  assert.deepEqual(pickers(), ["Model and effort: GPT-6.2 Sol, High"]);
  assert.equal(
    reads.filter((path) => path === "/v1/account/agent-favourites").length,
    1,
  );
});

test("the keyboard moves a favourite by its handle, and the move saves the list in its new order", async (t) => {
  t.after(cleanup);
  const { saves } = paneRoutes(t, {
    favourites: favouritesAnswer([opusHigh, solHigh]),
  });
  await drawPane();
  const handle = screen.getByRole("button", { name: "Reorder Opus 5.5 High" });
  handle.focus();
  await settle(() => {
    fireEvent.keyDown(handle, { key: " " });
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    fireEvent.keyDown(handle, { key: " " });
  });
  assert.deepEqual(saves, [{ favourites: [solHigh, opusHigh] }]);
  assert.deepEqual(pickers(), [
    "Model and effort: GPT-6.2 Sol, High",
    "Model and effort: Opus 5.5, High",
  ]);
});

test("Add a favourite adds the model at the end at the next free effort, saves at once and moves the focus to the new picker", async (t) => {
  t.after(cleanup);
  const { saves } = paneRoutes(t, {
    favourites: favouritesAnswer([opusHigh, solHigh]),
  });
  await drawPane();
  await add("Opus 5.5");
  const medium = { ...opusHigh, effort: "medium" };
  assert.deepEqual(saves, [{ favourites: [opusHigh, solHigh, medium] }]);
  assert.equal(
    document.activeElement?.getAttribute("aria-label"),
    "Model and effort: Opus 5.5, Medium",
  );
});

test("a pick of a model that is a favourite at every effort saves nothing and says why", async (t) => {
  t.after(cleanup);
  const astra = (effort: AgentChoice["effort"]): AgentChoice => ({
    agent: "codex",
    model: "gpt-6.2-astra",
    effort,
  });
  const { saves } = paneRoutes(t, {
    favourites: favouritesAnswer([astra("medium"), astra("high")]),
  });
  await drawPane();
  await add("GPT-6.2 Astra");
  assert.deepEqual(saves, []);
  const line = screen.getByText(
    "GPT-6.2 Astra is already a favourite at every effort.",
  );
  assert.equal(line.getAttribute("role"), "status");
});

test("five favourites turn Add a favourite off with the line that says why", async (t) => {
  t.after(cleanup);
  const five: AgentChoice[] = (
    ["low", "medium", "high", "xhigh", "max"] as const
  ).map((effort) => ({ ...opusHigh, effort }));
  paneRoutes(t, { favourites: favouritesAnswer(five) });
  await drawPane();
  assert.equal(
    screen
      .getByRole("button", { name: "Add a favourite" })
      .getAttribute("aria-disabled"),
    "true",
  );
  assert.ok(
    screen.getByText(
      "The model menu shows five favourites at most. Remove one to add another.",
    ),
  );
});

test("a failed save keeps the saved list, with the cause above it", async (t) => {
  t.after(cleanup);
  const { saves } = paneRoutes(t, {
    favourites: favouritesAnswer([opusHigh, solHigh]),
    save: () => failed("unavailable"),
  });
  await drawPane();
  await settle(() =>
    fireEvent.click(
      screen.getByRole("button", { name: "Remove Opus 5.5 High" }),
    ),
  );
  assert.equal(saves.length, 1);
  assert.equal(
    screen.getByRole("alert").textContent,
    "The change wasn’t saved. Try again.",
  );
  assert.deepEqual(pickers(), [
    "Model and effort: Opus 5.5, High",
    "Model and effort: GPT-6.2 Sol, High",
  ]);
});

test("a failed save of the first favourite shows the empty line, with the cause above it and Details beneath it", async (t) => {
  t.after(cleanup);
  const { saves } = paneRoutes(t, { save: () => failed("unavailable") });
  await drawPane();
  await add("Opus 5.5");
  assert.deepEqual(saves, [{ favourites: [opusHigh] }]);
  // The cause, the empty line and Details stand in one failure frame.
  const cause = screen.queryByRole("alert");
  const frame = cause?.parentElement ?? document.body;
  assert.deepEqual(
    {
      cause: cause?.textContent,
      empty: within(frame).queryByText(
        "Add a favourite to show it first in the model menu.",
      )?.tagName,
      details: within(frame).queryByText("Details")?.tagName,
      rows: pickers(),
    },
    {
      cause: "The change wasn’t saved. Try again.",
      empty: "P",
      details: "SUMMARY",
      rows: [],
    },
  );
});

test("after a save that the account took and a later one that failed, the section shows the list of the save that it took", async (t) => {
  t.after(cleanup);
  const haikuHigh: AgentChoice = { ...opusHigh, model: "claude-haiku-5-5" };
  let release: () => void = () => undefined;
  const firstWaits = new Promise<void>((resolve) => (release = resolve));
  const { saves } = paneRoutes(t, {
    favourites: favouritesAnswer([opusHigh, solHigh, haikuHigh]),
    save: async (body) => {
      if (saves.length > 1) return failed("unavailable");
      await firstWaits;
      return Response.json(body);
    },
  });
  await drawPane();
  const remove = (name: string) =>
    settle(() => fireEvent.click(screen.getByRole("button", { name })));
  // One save runs at a time, so the second removal waits for the first.
  await remove("Remove Opus 5.5 High");
  await settle(release);
  await remove("Remove GPT-6.2 Sol High");
  assert.deepEqual(saves, [
    { favourites: [solHigh, haikuHigh] },
    { favourites: [haikuHigh] },
  ]);
  assert.equal(
    screen.getByRole("alert").textContent,
    "The change wasn’t saved. Try again.",
  );
  assert.deepEqual(pickers(), [
    "Model and effort: GPT-6.2 Sol, High",
    "Model and effort: Haiku 5.5, High",
  ]);
});

test("a favourite whose model left the list shows greyed with its model ID, and no favourite shows the empty line", async (t) => {
  t.after(cleanup);
  const retired: AgentChoice = {
    agent: "claude",
    model: "claude-opus-5-1",
    effort: "max",
  };
  paneRoutes(t, { favourites: favouritesAnswer([retired]) });
  await drawPane();
  assert.deepEqual(pickers(), ["Model and effort: claude-opus-5-1, Max"]);
  const line = screen.getByText(/^Hidden from the model menu/);
  assert.equal(
    line.textContent,
    "Hidden from the model menu, because claude-opus-5-1 is no longer available.",
  );
  assert.equal(within(line).getByText("claude-opus-5-1").tagName, "CODE");
  await settle(() =>
    fireEvent.click(
      screen.getByRole("button", { name: "Remove claude-opus-5-1 Max" }),
    ),
  );
  assert.ok(
    screen.getByText("Add a favourite to show it first in the model menu."),
  );
});
