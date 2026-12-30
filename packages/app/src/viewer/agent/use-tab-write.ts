import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { asApiError, unexpectedError } from "../../api/errors";
import type { ApiError } from "../../api/errors";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";

import { sendRefusal, useNotedSend } from "./refusals";
import type { PlacedRefusal, Spent } from "./state";

/** A refused send, with the key of the place that sent it. */
interface Refused {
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

type Send = (key: string, work: () => Promise<void>) => void;

/** The one write of the Agent tab, which each of its places sends through. */
export interface TabWrite {
  /** The write, with the refusal that stands. */
  send: Write;
  /** The place that the refusal or failure of `send` belongs to. */
  sentKey: string | undefined;
  /** The refusal that the tab answers in its own way, with its place. */
  refusal: PlacedRefusal | undefined;
  /** Send as a press asks: nothing goes while another send works. */
  write: Send;
  /**
   * Send for a press whose files uploaded again first. It waits for the send
   * of another place that works now, and leaves a refusal of that place in
   * view. It sends nothing once the reader left the branch.
   */
  writeLater: Send;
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
  const shown = useRef<string>(undefined);
  const refused = useRef<Refused>(undefined);
  const settled = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    shown.current = scope;
    refused.current = undefined;
    setStored((current) => (current.scope === scope ? current : { scope }));
    return () => {
      shown.current = undefined;
    };
  }, [scope]);

  // Every send and start of the tab runs here, so none leaves out the report
  // of its refusal.
  const start = useCallback(
    (key: string, work: () => Promise<void>, later: boolean) =>
      run(async () => {
        const last = refused.current;
        refused.current = undefined;
        setStored((current) => ({
          scope,
          key,
          stood: later ? (last ?? current.stood) : undefined,
        }));
        try {
          await noted(work());
        } catch (caught) {
          if (shown.current === scope)
            refused.current = {
              key,
              error: asApiError(caught) ?? unexpectedError(),
            };
          throw caught;
        }
      }),
    [run, noted, scope],
  );
  const now = useCallback<Send>(
    (key, work) => {
      const going = start(key, work, false);
      settled.current = settled.current.then(() => going);
    },
    [start],
  );
  const writeLater = useCallback<Send>(
    (key, work) => {
      settled.current = settled.current.then(() =>
        shown.current === scope ? start(key, work, true) : undefined,
      );
    },
    [start, scope],
  );
  const clear = useCallback(() => {
    refused.current = undefined;
    setStored((current) => ({ ...current, stood: undefined }));
    clearError();
  }, [clearError]);

  const { stood } = sends;
  const error = write.error ?? stood?.error;
  const sentKey = write.error ? sends.key : (stood?.key ?? sends.key);
  const send = useMemo(
    () => ({ ...write, error, clearError: clear }),
    [write, error, clear],
  );
  const refusal = useMemo(() => {
    const answered = error && sendRefusal(error);
    return answered && sentKey !== undefined
      ? { key: sentKey, refusal: answered }
      : undefined;
  }, [error, sentKey]);
  return { send, sentKey, refusal, write: now, writeLater };
}
