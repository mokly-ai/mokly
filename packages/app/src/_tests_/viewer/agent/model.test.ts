import assert from "node:assert/strict";
import { test } from "node:test";

import type { DropdownListEntry } from "@firna/ui/dropdown";

import {
  listedModel,
  nearestEffort,
  sessionChoice,
  shownFavourites,
} from "../../../viewer/agent/model";
import type { ModelChoice } from "../../../viewer/agent/model";
import { modelMenuRows } from "../../../viewer/agent/model-menu";
import type { ModelMenuInput } from "../../../viewer/agent/model-menu";

import { modelList, opusHigh } from "./model-fixture";

/** A model of the fixture list, by its ID. */
function model(id: string) {
  const found = listedModel(modelList, id);
  if (found === undefined) throw new Error("No model " + id);
  return found;
}

/** Each row as a screen reader meets it: its kind, its name and its mark. */
function rows(entries: readonly DropdownListEntry[]) {
  return entries.map((entry) => [
    entry.type,
    "accessibilityLabel" in entry && entry.accessibilityLabel !== undefined
      ? entry.accessibilityLabel
      : entry.label,
    entry.type === "item" ? entry.selected === true : undefined,
  ]);
}

/** Press the row with the ID `id`. */
function press(entries: readonly DropdownListEntry[], id: string): void {
  const row = entries.find((entry) => entry.id === id);
  if (row === undefined || !("onPress" in row) || row.onPress === undefined)
    throw new Error("No row " + id);
  row.onPress();
}

/** The menu's rows over the fixture list, with its picks recorded. */
function menu(input: Partial<ModelMenuInput>) {
  const picks: [ModelChoice, boolean][] = [];
  const shown = modelMenuRows({
    list: modelList,
    favourites: [],
    choice: opusHigh,
    sessionAgent: undefined,
    onPick: (choice, newSession) => picks.push([choice, newSession]),
    ...input,
  });
  return { ...shown, picks };
}

test("the nearest effort is the effort itself, else the nearest lower one offered, else the lowest", () => {
  assert.deepEqual(
    [
      nearestEffort(model("gpt-6.2-astra"), "high"),
      nearestEffort(model("gpt-6.2-astra"), "max"),
      nearestEffort(model("gpt-6.2-astra"), "low"),
      nearestEffort(model("claude-haiku-5-5"), "max"),
    ],
    ["high", "high", "medium", "xhigh"],
  );
});

test("a session's tab starts at its newest turn, else at its agent's default model at the nearest effort for the default effort", () => {
  const turn: ModelChoice = { model: "gpt-6.2-astra", effort: "medium" };
  assert.deepEqual(
    [
      sessionChoice(modelList, "codex", turn),
      sessionChoice(modelList, "codex", undefined),
      sessionChoice(modelList, "claude", undefined),
    ],
    [turn, { model: "gpt-6.2-sol", effort: "high" }, opusHigh],
  );
});

test("the menu lists the shown favourites, All models and Effort, marks only an exact favourite, and marks a favourite of the other agent as a new session", () => {
  const favourites = shownFavourites(modelList, [
    { agent: "claude", model: "claude-opus-5-5", effort: "high" },
    { agent: "claude", model: "claude-opus-5-1", effort: "max" },
    { agent: "codex", model: "gpt-6.2-sol", effort: "high" },
    { agent: "claude", model: "claude-opus-5-5", effort: "max" },
  ]);
  const { entries, picks } = menu({ favourites, sessionAgent: "claude" });
  assert.deepEqual(rows(entries), [
    ["item", "Opus 5.5 High", true],
    ["item", "GPT-6.2 Sol High, New session", false],
    ["item", "Opus 5.5 Max", false],
    ["divider", "", undefined],
    ["item", "All models", false],
    ["divider", "", undefined],
    ["item", "Effort, High", false],
  ]);
  press(entries, "favourite:1");
  assert.deepEqual(picks, [[{ model: "gpt-6.2-sol", effort: "high" }, true]]);
});

test("All models groups each agent's models, marks the current model, and a pick keeps the nearest effort", () => {
  const choice: ModelChoice = { model: "claude-opus-5-5", effort: "max" };
  const { submenus, picks } = menu({ choice, sessionAgent: "claude" });
  const all = submenus["all-models"].entries;
  assert.deepEqual(rows(all), [
    ["section", "Claude", undefined],
    ["item", "Opus 5.5", true],
    ["item", "Haiku 5.5", false],
    ["section", "Codex", undefined],
    ["item", "GPT-6.2 Sol, New session", false],
    ["item", "GPT-6.2 Astra, New session", false],
  ]);
  press(all, "model:claude-haiku-5-5");
  press(all, "model:gpt-6.2-astra");
  assert.deepEqual(picks, [
    [{ model: "claude-haiku-5-5", effort: "xhigh" }, false],
    [{ model: "gpt-6.2-astra", effort: "high" }, true],
  ]);
});

test("Effort lists the efforts of the current model, and a draft opens no new session for either agent", () => {
  const choice: ModelChoice = { model: "gpt-6.2-astra", effort: "high" };
  const { submenus, picks } = menu({ choice });
  const efforts = submenus.effort.entries;
  assert.deepEqual(rows(efforts), [
    ["item", "Medium", false],
    ["item", "High", true],
  ]);
  press(efforts, "effort:medium");
  press(submenus["all-models"].entries, "model:claude-opus-5-5");
  assert.deepEqual(picks, [
    [{ model: "gpt-6.2-astra", effort: "medium" }, false],
    [opusHigh, false],
  ]);
});
