import type { AgentModels } from "../../../data/agent-models";
import type { ModelChoice } from "../../../viewer/agent/model";
import type { ModelSource } from "../../../viewer/agent/use-agent-models";

/**
 * A model list of two models of each agent, as the model list route answers
 * it: the models of each agent together, the most able first, with Opus 5.5
 * at High as the default choice. Astra offers Medium and High only, so the
 * nearest effort shows on it.
 */
export const modelList: AgentModels = {
  models: [
    {
      agent: "claude",
      model: "claude-opus-5-5",
      label: "Opus 5.5",
      efforts: ["low", "medium", "high", "xhigh", "max"],
    },
    {
      agent: "claude",
      model: "claude-haiku-5-5",
      label: "Haiku 5.5",
      efforts: ["low", "medium", "high", "xhigh"],
    },
    {
      agent: "codex",
      model: "gpt-6.2-sol",
      label: "GPT-6.2 Sol",
      efforts: ["low", "medium", "high", "xhigh"],
    },
    {
      agent: "codex",
      model: "gpt-6.2-astra",
      label: "GPT-6.2 Astra",
      efforts: ["medium", "high"],
    },
  ],
  defaultChoice: { agent: "claude", model: "claude-opus-5-5", effort: "high" },
};

/** The default choice, as a place holds it. */
export const opusHigh: ModelChoice = {
  model: "claude-opus-5-5",
  effort: "high",
};

/** The model list read, with no favourites. */
export const readModels: ModelSource = {
  list: { status: "ready", value: modelList },
  favourites: [],
};
