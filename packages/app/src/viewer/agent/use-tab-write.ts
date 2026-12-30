import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { asApiError, unexpectedError } from "../../api/errors";
import type { ApiError } from "../../api/errors";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";

import { sendRefusal, useNotedSend } from "./refusals";
import type { PlacedRefusal, Spent } from "./state";

/** A refused send, with the branch and the key of the place that sent it. */
interface Refused {
  scope: string;
  key: string;
  error: ApiError;
}

/** The sends of one branch's tab, which a branch change resets. */
interface Sends {
  scope: string;
  /** The place of the last send. */
  key?: string;
  /** A refusal of another place that stands through a send after it. */
  stood?: Refused | undefined;
}

/** The one write of the Agent tab, which each of its places sends through. */
export interface TabWrite {
  /** The write, with the refusal that stands. */
  send: Write;
  /** The place that the refusal or failure of `send` belongs to. */
  sentKey: string | undefined;
  /** The refusal that the tab answers in its own way, with its place. */
  refusal: PlacedRefusal | undefined;
  /**
   * Send from the place of the key, and answer whether the send began: nothing
   * goes while another send works. A send that waited for its files, as
   * `later` says, leaves the refusal of another place in view, because the
   * reader may not have seen it.
   */
  write: (key: string, work: () => Promise<void>, later?: boolean) => boolean;
}

export function useTabWrite(
  scope: string,
  onSpent: (spent: Spent) => void,
): TabWrite {
  const noted = useNotedSend(onSpent);
  // Send refuses a blank message itself, so the write can always be sent.
  const write = useWrite(nothingToDo, alwaysSendable);
  const { run, clearError } = write;
  const [stored, setStored] = useState<Sends>({ scope });
  const sends = stored.scope === scope ? stored : { scope };
  const refused = useRef<Refused>(undefined);

  useEffect(
    () =>
      setStored((current) => (current.scope === scope ? current : { scope })),
    [scope],
  );

  // Every send and start of the tab runs here, so none leaves out the report
  // of its refusal.
  const send = useCallback<TabWrite["write"]>(
    (key, work, later = false) => {
      let began = false;
      void run(async () => {
        began = true;
        const last = refused.current;
        refused.current = undefined;
        setStored((current) => ({
          scope,
          key,
          stood: later
            ? last?.scope === scope
              ? last
              : current.stood
            : undefined,
        }));
        try {
          await noted(work());
        } catch (caught) {
          const error = asApiError(caught) ?? unexpectedError();
          refused.current = { scope, key, error };
          throw caught;
        }
      });
      return began;
    },
    [run, noted, scope],
  );
  const clear = useCallback(() => {
    refused.current = undefined;
    setStored((current) => ({ ...current, stood: undefined }));
    clearError();
  }, [clearError]);

  const { stood } = sends;
  const error = write.error ?? stood?.error;
  const sentKey = write.error ? sends.key : (stood?.key ?? sends.key);
  const shown = useMemo(
    () => ({ ...write, error, clearError: clear }),
    [write, error, clear],
  );
  const refusal = useMemo(() => {
    const answered = error && sendRefusal(error);
    return answered && sentKey !== undefined
      ? { key: sentKey, refusal: answered }
      : undefined;
  }, [error, sentKey]);
  return { send: shown, sentKey, refusal, write: send };
}
