import assert from "node:assert/strict";
import { test } from "node:test";

import type { AgentChoice } from "../../../data/agent-models";
import { addedFavourite } from "../../../settings/panes/favourites-rules";
import { listedModel } from "../../../viewer/agent/model";
import { modelList } from "../../viewer/agent/model-fixture";

/** A model of the fixture list, by its ID. */
function model(id: string) {
  const found = listedModel(modelList, id);
  if (found === undefined) throw new Error("No model " + id);
  return found;
}

/** Opus 5.5 favourites at the given efforts. */
function opusAt(...efforts: AgentChoice["effort"][]): AgentChoice[] {
  return efforts.map((effort) => ({
    agent: "claude",
    model: "claude-opus-5-5",
    effort,
  }));
}

test("Add a favourite takes the nearest effort for the default choice's, then the free efforts below it, nearest first, then above it", () => {
  const opus = model("claude-opus-5-5");
  const effort = (favourites: AgentChoice[]) =>
    addedFavourite(modelList, favourites, opus)?.effort;
  assert.deepEqual(
    [
      effort([]),
      effort(opusAt("high")),
      effort(opusAt("high", "medium")),
      effort(opusAt("high", "medium", "low")),
      effort(opusAt("high", "medium", "low", "xhigh")),
    ],
    ["high", "medium", "low", "xhigh", "max"],
  );
});

test("Add a favourite adds nothing when each effort of the model is a favourite, and starts a model without the default effort at its nearest one", () => {
  const astra = model("gpt-6.2-astra");
  const taken: AgentChoice[] = [
    { agent: "codex", model: "gpt-6.2-astra", effort: "medium" },
    { agent: "codex", model: "gpt-6.2-astra", effort: "high" },
  ];
  const atMax = {
    ...modelList,
    defaultChoice: { ...modelList.defaultChoice, effort: "max" as const },
  };
  assert.deepEqual(
    [
      addedFavourite(modelList, taken, astra),
      addedFavourite(atMax, [], model("claude-haiku-5-5")),
    ],
    [
      undefined,
      { agent: "claude", model: "claude-haiku-5-5", effort: "xhigh" },
    ],
  );
});
