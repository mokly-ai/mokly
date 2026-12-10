import { asApiError } from "../../api/errors";
import type { ApiError } from "../../api/errors";

import type { SendRefusal, Spent } from "./state";

/**
 * The refusals of a send that the tab answers in its own way: a spent pool
 * shows the spent notice, whose fact the refusal writes into the viewer's
 * project read through `noteSpent`, the limit of two its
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
