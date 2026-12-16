import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { cleanup, fireEvent, screen } from "@testing-library/react";

import type { AgentChoice } from "../../../data/agent-models";

import {
  drawPane,
  favouritesAnswer,
  held,
  paneRoutes,
  settle,
} from "./favourites-fixture";

/*
 * The rows of the Favourites section while a pick in a row's own picker
 * saves: the section shows and sends one row for each model and effort, and
 * the row keeps its place in the tree, so the picker keeps the focus. Expo
 * Router resolves to the press doubles, and `@mokly/ui` through its `import`
 * condition.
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

/** Open a row's picker, open All models in it, and pick a model there. */
async function pickModel(picker: string, model: string): Promise<void> {
  const face = screen.getByRole("button", { name: picker });
  face.focus();
  fireEvent.click(face);
  // The menu draws its rows once the package has measured the face, in a
  // timer of its own, so each lookup waits for the row itself.
  fireEvent.click(
    await screen.findByRole(
      "menuitem",
      { name: "All models" },
      { timeout: 10_000 },
    ),
  );
  const row = await screen.findByRole(
    "menuitem",
    { name: model },
    { timeout: 10_000 },
  );
  await settle(() => fireEvent.click(row));
}

test("a pick in a row's picker of a choice that another row holds shows one row and sends one entry", async (t) => {
  t.after(cleanup);
  const save = held();
  const { saves } = paneRoutes(t, {
    favourites: favouritesAnswer([opusHigh, solHigh]),
    save: () => save.answer(),
  });
  await drawPane();
  await pickModel("Model and effort: GPT-6.2 Sol, High", "Opus 5.5");
  assert.deepEqual(
    { saves, rows: pickers() },
    {
      saves: [{ favourites: [opusHigh] }],
      rows: ["Model and effort: Opus 5.5, High"],
    },
  );
  await settle(() => save.end(Response.json({ favourites: [opusHigh] })));
});

test("after a pick in a row's picker, the picker keeps the focus with its new choice", async (t) => {
  t.after(cleanup);
  paneRoutes(t, { favourites: favouritesAnswer([opusHigh, solHigh]) });
  await drawPane();
  await pickModel("Model and effort: GPT-6.2 Sol, High", "Haiku 5.5");
  assert.deepEqual(
    {
      rows: pickers(),
      focused: document.activeElement?.getAttribute("aria-label"),
    },
    {
      rows: [
        "Model and effort: Opus 5.5, High",
        "Model and effort: Haiku 5.5, High",
      ],
      focused: "Model and effort: Haiku 5.5, High",
    },
  );
});
