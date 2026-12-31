import { useCallback } from "react";

import { asApiError } from "../../api/errors";
import type { ApiError } from "../../api/errors";
import { canRetry } from "../../api/form-error";
import { useReportPause } from "../../data/configuration-provider";

import type { SendRefusal, Spent } from "./state";

/**
 * The refusals of a send that the tab answers in its own way: a spent pool
 * shows the spent notice, the limit of two its refusal with the rows of the
 * running branches, and a message that no login can run the no-login notice,
 * with the facts of what is spent. A pause of agent messages shows nothing of
 * its own: the page's pause fact draws its line, and only while it holds.
 * `useNotedSend` reports the facts of a spent pool and of a pause. Every other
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
 * Whether a refusal alone puts a notice at its composer: no login can run the
 * message, or the workspace is at its limit. The project read holds the fact
 * of a spent pool, and the page's configuration the one of a pause.
 */
export function holdsNotice(error: ApiError): boolean {
  const kind = sendRefusal(error)?.kind;
  return kind === "no-login" || kind === "limit";
}

/**
 * Send a message or a start, and report the fact of its refusal to the one
 * holder of that fact: a spent pool to the viewer's project read, and a pause
 * of agent messages to the page's configuration. The refusal still fails the
 * write.
 */
export function useNotedSend(
  onSpent: (spent: Spent) => void,
): <T>(work: Promise<T>) => Promise<T> {
  const reportPause = useReportPause();
  return useCallback(
    async (work) => {
      try {
        return await work;
      } catch (caught) {
        const refused = asApiError(caught);
        const spent = refused?.dataFor("agent-minutes-spent");
        if (spent) onSpent(spent);
        if (refused?.reason === "agent-messages-paused") reportPause();
        throw caught;
      }
    },
    [onSpent, reportPause],
  );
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
