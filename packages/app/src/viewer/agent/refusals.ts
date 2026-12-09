import type { ApiError } from "../../api/errors";

import type { SendRefusal } from "./state";

/**
 * The refusals of a send that the tab answers in its own way: a spent pool
 * shows the spent notice from the refusal's data, the limit of two its
 * refusal with the rows of the running branches, and a message that no login
 * can run the no-login notice. Every other refusal is the composer's own
 * write failure, with the shared copy of its reason.
 *
 * `agent-login-required` is the reason that the turns milestone adds. The
 * generated reasons do not have it yet, so it is read from the raw reason,
 * and its data, which names what is spent, waits for the generated types.
 */
export function sendRefusal(error: ApiError): SendRefusal | undefined {
  const spent = error.dataFor("agent-minutes-spent");
  if (spent) return { kind: "spent", spent };
  const limit = error.dataFor("agent-sandbox-limit");
  if (limit) return { kind: "limit", error, branches: limit.branches };
  if (error.rawReason === "agent-login-required") return { kind: "no-login" };
  return undefined;
}
