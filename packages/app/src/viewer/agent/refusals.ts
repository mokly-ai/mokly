import { asApiError } from "../../api/errors";
import type { ApiError } from "../../api/errors";
import { canRetry } from "../../api/form-error";

import type { SendRefusal, Spent } from "./state";

/**
 * The refusals of a send that the tab answers in its own way: a spent pool
 * shows the spent notice, whose fact the refusal writes into the viewer's
 * project read through `noteSpent`, the limit of two its
 * refusal with the rows of the running branches, and a message that no login
 * can run the no-login notice, with the facts of what is spent, and a pause
 * of agent messages the line over the composer. Every other
 * refusal is the composer's own write failure, with the shared copy of its
 * reason.
 */
export function sendRefusal(error: ApiError): SendRefusal | undefined {
  const spent = error.dataFor("agent-minutes-spent");
  if (spent) return { kind: "spent", spent };
  const limit = error.dataFor("agent-sandbox-limit");
  if (limit) return { kind: "limit", error, branches: limit.branches };
  if (error.reason === "agent-messages-paused") return { kind: "paused" };
  if (error.reason === "agent-login-required")
    return { kind: "no-login", data: error.dataFor("agent-login-required") };
  return undefined;
}

/**
 * Send a message or a start, and write the fact of a spent refusal into the
 * viewer's project read, which is the one answer of the spent notice. The
 * refusal still fails the write.
 */
export async function noteSpent<T>(
  work: Promise<T>,
  onSpent: (spent: Spent) => void,
): Promise<T> {
  try {
    return await work;
  } catch (caught) {
    const spent = asApiError(caught)?.dataFor("agent-minutes-spent");
    if (spent) onSpent(spent);
    throw caught;
  }
}

/**
 * Send the messages of a retry, and forget its unsent rest after a refusal
 * that the same messages would meet again. The refusal still fails the write.
 */
export async function forgetSettled<T>(
  work: Promise<T>,
  forget: () => void,
): Promise<T> {
  try {
    return await work;
  } catch (caught) {
    const refused = asApiError(caught);
    if (refused && !canRetry(refused)) forget();
    throw caught;
  }
}
