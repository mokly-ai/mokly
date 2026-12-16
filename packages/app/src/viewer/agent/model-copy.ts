import type { AgentEffort } from "../../data/agent-sessions";

/**
 * The words of the composer's model menu and of a favourite's picker, as
 * `viewer-chrome-agent-model-menu.md` gives them. The catalogue's drawings
 * draw the same words from `docs/mockups/src/fixtures/agent-models.ts`, and
 * the label comparison reads them here, so each one is a whole literal. The
 * labels of the models come from the model list.
 */
export const modelCopy = {
  /** The menu's name, and the start of its face's name. */
  menu: "Model and effort",
  /** The name of a face from the choice that it shows. */
  face: (model: string, effort: string) =>
    `Model and effort: ${model}, ${effort}`,
  allModels: "All models",
  effort: "Effort",
  /** The name of Effort's row, with the current effort. */
  effortRow: (effort: string) => `Effort, ${effort}`,
  back: "Back",
  /** A row that opens a new session, with what a screen reader hears. */
  newSession: (name: string) => `${name}, New session`,
  /** The heading of each agent's group of models. */
  agents: { claude: "Claude", codex: "Codex" },
  efforts: {
    low: "Low",
    medium: "Medium",
    high: "High",
    xhigh: "Extra high",
    max: "Max",
  } satisfies Record<AgentEffort, string>,
  /** What a screen reader hears while the model list is read. */
  reading: "Reading the models",
} as const;
