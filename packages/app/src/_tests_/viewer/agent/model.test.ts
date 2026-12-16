import assert from "node:assert/strict";
import { test } from "node:test";

import type { DropdownListEntry } from "@firna/ui/dropdown";

import {
  defaultModelChoice,
  modelMenuEntries,
} from "../../../viewer/agent/model";
import type { ModelChoice } from "../../../viewer/agent/model";

/** Each row as the menu draws it: its kind, its words and whether it is marked. */
function rows(entries: readonly DropdownListEntry[]) {
  return entries.map((entry) => [
    entry.type,
    entry.label,
    "selected" in entry ? entry.selected : undefined,
  ]);
}

/** Press the row whose words are `label`. */
function press(entries: readonly DropdownListEntry[], label: string): void {
  const row = entries.find((entry) => entry.label === label);
  if (row === undefined || !("onPress" in row) || row.onPress === undefined)
    throw new Error("No row " + label);
  row.onPress();
}

test("the model menu offers Opus, Sonnet and Haiku, then Low to Max, with a new composer's Opus at High marked", () => {
  assert.deepEqual(
    rows(modelMenuEntries(defaultModelChoice, () => undefined)),
    [
      ["section", "Model", undefined],
      ["item", "Opus", true],
      ["item", "Sonnet", false],
      ["item", "Haiku", false],
      ["section", "Effort", undefined],
      ["item", "Low", false],
      ["item", "Medium", false],
      ["item", "High", true],
      ["item", "Extra high", false],
      ["item", "Max", false],
    ],
  );
});

test("a pick in the model menu changes only its own part of the choice", () => {
  const picked: ModelChoice[] = [];
  const choice: ModelChoice = {
    model: "claude-sonnet-5-5",
    effort: "xhigh",
  };
  const entries = modelMenuEntries(choice, (next) => picked.push(next));
  assert.deepEqual(
    rows(entries).filter(([, , selected]) => selected === true),
    [
      ["item", "Sonnet", true],
      ["item", "Extra high", true],
    ],
  );
  press(entries, "Haiku");
  press(entries, "Low");
  assert.deepEqual(picked, [
    { model: "claude-haiku-5-5", effort: "xhigh" },
    { model: "claude-sonnet-5-5", effort: "low" },
  ]);
});
