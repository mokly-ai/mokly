import type { AgentModels } from "../../data/agent-models";
import type {
  AgentSessionEvent,
  SessionAgent,
} from "../../data/agent-sessions";
import type { Resource } from "../../data/use-resource";

import { agentOf, defaultChoiceOf, newestTurn, sessionChoice } from "./model";
import type { ModelChoice } from "./model";
import { fallbackAgent } from "./session-agent";
import type { AgentView, FootPlace } from "./state";

/**
 * The model choice of each place of the Agent tab, which each tab keeps for
 * itself (`viewer-chrome-agent-model-menu.md`, "The Face"), and the move of
 * a draft to a new session when a pick names a model of the other agent.
 */

/** The events of the session whose log the tab shows, as the follow reads them. */
export interface ShownEvents {
  sessionId: string;
  state: Resource<readonly AgentSessionEvent[]>;
}

/**
 * The choice of a place: the one that the reader picked there, or the one it
 * starts at. A draft starts at the default choice, and a session's tab at its
 * newest turn, which waits for the session's log. Without the model list, no
 * place has a choice.
 */
export function placeChoice(input: {
  list: Resource<AgentModels>;
  place: FootPlace;
  picked: ModelChoice | undefined;
  events: ShownEvents | undefined;
}): ModelChoice | undefined {
  const { list, place, picked, events } = input;
  if (list.status !== "ready") return undefined;
  if (picked !== undefined) return picked;
  if (place.kind !== "session") return defaultChoiceOf(list.value);
  const session = place.session;
  if (events?.sessionId !== session.id || events.state.status !== "ready")
    return undefined;
  return sessionChoice(
    list.value,
    session.agent,
    newestTurn(events.state.value),
  );
}

/**
 * The agent of a place: its session's, or the agent of a draft's choice,
 * which a pick of a model of the other agent changes.
 */
export function choiceAgent(
  list: Resource<AgentModels>,
  place: FootPlace,
  choice: ModelChoice | undefined,
): SessionAgent {
  if (place.kind === "session") return place.session.agent;
  if (list.status !== "ready" || choice === undefined) return fallbackAgent;
  return agentOf(list.value, choice.model) ?? fallbackAgent;
}

/**
 * The text of the draft tab after a move: the moved text after the text that
 * the draft tab already holds, on a new line, so no text is lost.
 */
export function movedText(held: string, moved: string): string {
  if (held === "") return moved;
  if (moved === "") return held;
  return held + "\n" + moved;
}

/**
 * The picked choices without one place's, which then starts again at its
 * first choice: a new draft at the default choice.
 */
export function withoutChoice(
  choices: Readonly<Record<string, ModelChoice>>,
  place: string,
): Record<string, ModelChoice> {
  return Object.fromEntries(
    Object.entries(choices).filter(([key]) => key !== place),
  );
}

/**
 * The place under the log of a view: the shown tab's, the draft on a branch
 * that Mokly did not make, or the draft tab where the view shows neither.
 */
export function shownPlace(view: AgentView | undefined): FootPlace {
  if (view?.kind === "branch-draft")
    return { kind: "branch-draft", branch: view.start };
  if (
    view?.kind === "agent-branch" &&
    view.current &&
    "session" in view.current
  )
    return { kind: "session", session: view.current.session };
  return { kind: "draft" };
}
