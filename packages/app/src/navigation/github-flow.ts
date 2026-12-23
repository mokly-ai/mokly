import type { Connection } from "../api/types";

import { parseInstallationId } from "./installation-id";
import {
  flowStorage,
  isFlowCredential,
  matchProviderCallback,
  readFlowRecord,
  removeFlowRecords,
  writeFlowRecord,
} from "./provider-flow";
import type { ProviderCallbackAttempt } from "./provider-flow";
import { one } from "./provider-query";

/** The GitHub round trips that can be in flight in one browser tab. */
export type GitHubFlowPurpose =
  "sign-in" | "connect" | "install-setup" | "install-authorize";

/** Stable tab-scoped storage keys for each GitHub provider round trip. */
export const githubFlowKeys: Record<GitHubFlowPurpose, string> = {
  "sign-in": "mkc:github-flow:sign-in",
  connect: "mkc:github-flow:connect",
  "install-setup": "mkc:github-flow:install-setup",
  "install-authorize": "mkc:github-flow:install-authorize",
};

/** A validated GitHub identity callback, or a local refusal with no request. */
export type GitHubCallbackAttempt = ProviderCallbackAttempt<
  "sign-in" | "connect" | "install-authorize"
>;

/**
 * A validated GitHub App setup return, a request an owner of the GitHub
 * organization still has to approve, or a local refusal with no request.
 */
export type GitHubInstallationAttempt =
  | {
      status: "valid";
      installationId: number;
      state: string;
      codeVerifier: string;
    }
  | { status: "requested" }
  | { status: "invalid" };

const allKeys = Object.values(githubFlowKeys);
const callbackPurposes = ["sign-in", "connect", "install-authorize"] as const;
const callbackKeys = callbackPurposes.map((purpose) => githubFlowKeys[purpose]);

/**
 * Replace every prior GitHub trip in this tab with the provider values the API
 * just issued. A caller only leaves for GitHub after this returns true. The
 * tab's Google record is not a GitHub trip, so it stays.
 */
export function storeGitHubFlow(
  purpose: GitHubFlowPurpose,
  connection: Connection,
): boolean {
  const storage = flowStorage();
  if (storage === undefined) return false;
  removeFlowRecords(storage, allKeys);
  return writeFlowRecord(storage, githubFlowKeys[purpose], connection);
}

/**
 * Consume one identity callback's query, as the landing captured it, and the
 * matching tab record. Invalid, duplicate or ambiguous input never reaches the
 * API.
 */
export function consumeGitHubCallback(
  input: URLSearchParams,
): GitHubCallbackAttempt {
  const storage = flowStorage();
  if (storage === undefined) return { status: "invalid" };

  const candidates = callbackPurposes.flatMap((purpose) => {
    const flow = readFlowRecord(storage, githubFlowKeys[purpose]);
    return flow === undefined ? [] : [{ purpose, flow }];
  });
  removeFlowRecords(storage, callbackKeys);
  return matchProviderCallback(input, candidates);
}

/**
 * Consume one installation setup return's query, as the landing captured it,
 * and its tab-scoped verifier. The advisory `setup_action` query is read only
 * to recognize a request waiting for approval, which sends nothing anywhere;
 * it is never read for authority. A request still ends the tab's setup trip,
 * so a reload cannot replay it.
 */
export function consumeGitHubInstallation(
  input: URLSearchParams,
): GitHubInstallationAttempt {
  const storage = flowStorage();
  const requested = one(input, "setup_action") === "request";
  if (storage === undefined) {
    return requested ? { status: "requested" } : { status: "invalid" };
  }

  const installationId = parseInstallationId(one(input, "installation_id"));
  const state = one(input, "state");
  const flow = readFlowRecord(storage, githubFlowKeys["install-setup"]);
  removeFlowRecords(storage, [githubFlowKeys["install-setup"]]);
  if (requested) return { status: "requested" };
  if (
    installationId === undefined ||
    state === undefined ||
    !isFlowCredential(state) ||
    flow === undefined ||
    flow.state !== state
  ) {
    return { status: "invalid" };
  }
  return {
    status: "valid",
    installationId,
    state,
    codeVerifier: flow.codeVerifier,
  };
}

/**
 * The installation a stateless setup return names: a positive
 * `installation_id` with no `state`, from Redirect on update or an install
 * started on GitHub, and not a request waiting for approval, which is drawn
 * as one. No flow stands behind it, so the landing hands it to the connect
 * situation rather than to the API.
 */
export function statelessInstallation(
  input: URLSearchParams,
): number | undefined {
  if (input.getAll("state").length > 0) return undefined;
  if (one(input, "setup_action") === "request") return undefined;
  return parseInstallationId(one(input, "installation_id"));
}
