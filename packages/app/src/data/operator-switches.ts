import type { Configuration, OperatorNotice } from "../api/types";

import type { Resource } from "./use-resource";

/**
 * What the operator's switches and notice in the configuration answer mean
 * for the app. Only a settled answer changes a state: while the answer is
 * read, and after a failed read, new accounts stay open, agent messages stay
 * on and no notice shows, so the API's refusal is the only word on a switch
 * that the page could not read. Only an explicit `false` closes or pauses,
 * so an answer from an older API without these fields changes nothing.
 */

/** Whether the answer says that new accounts are closed. */
export function signUpsClosed(state: Resource<Configuration>): boolean {
  return state.status === "ready" && state.value.signUps === false;
}

/** Whether the answer says that agent messages are paused. */
export function agentMessagesPaused(state: Resource<Configuration>): boolean {
  return state.status === "ready" && state.value.agentMessages === false;
}

/** The operator's notice of the answer, if it has one. */
export function operatorNotice(
  state: Resource<Configuration>,
): OperatorNotice | undefined {
  return state.status === "ready"
    ? (state.value.notice ?? undefined)
    : undefined;
}
