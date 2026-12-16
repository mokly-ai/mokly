import type { ApiErrorData } from "../../api/error-data";
import { day } from "../../api/labels";
import type { SessionAgent } from "../../data/agent-sessions";

import { noticeCopy } from "./copy";

/** The facts of a refusal of a message that no login can run. */
export type LoginRequired = ApiErrorData["agent-login-required"];

/**
 * The words of the no-login notice from its refusal's facts and the
 * session's agent, as `agent-logins-notices.md` gives them: on Free, the line
 * that the trial credit is used; on Team, the line that the workspace is at
 * its overage limit until the day on which its billing period renews, in the
 * reader's time zone, as the Team spent notice names it, with an owner's Open
 * billing beside Connect Claude. Credits that are not spent, such as on a
 * deployment that serves none, and facts that this build cannot read give no
 * line. Mokly credits serve no Codex turn, so a Codex session's notice has no
 * line and no Open billing on any plan.
 */
export function noLoginWords(
  data: LoginRequired | undefined,
  owner: boolean,
  agent: SessionAgent,
): { detail: string | undefined; openBilling: boolean } {
  const none = { detail: undefined, openBilling: false };
  if (agent === "codex") return none;
  if (data === undefined || !data.creditsSpent) return none;
  if (data.plan === "free")
    return { detail: noticeCopy.noLogin.trial, openBilling: false };
  const renews = data.resetsAt === null ? undefined : day(data.resetsAt);
  if (renews === undefined) return none;
  return { detail: noticeCopy.noLogin.limit(renews), openBilling: owner };
}
