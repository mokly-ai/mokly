import { useCallback, useRef } from "react";

import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";

import { useNotedSend } from "./refusals";
import type { Spent } from "./state";

/** The one write of the Agent tab, which each of its places sends through. */
export interface TabWrite {
  send: Write;
  /** Send as a press asks: nothing goes while another send works. */
  write: (work: () => Promise<void>) => void;
  /**
   * Send for a press whose files uploaded again first. It waits for the send
   * of another place that works now. It sends nothing after a refusal that
   * came since the press, because a new send would take the refusal away
   * before the reader sees it.
   */
  writeLater: (work: () => Promise<void>) => void;
  /** A press starts: the last refusal goes. */
  pressed: () => void;
}

export function useTabWrite(onSpent: (spent: Spent) => void): TabWrite {
  const noted = useNotedSend(onSpent);
  // Send refuses a blank message itself, so the write can always be sent.
  const send = useWrite(nothingToDo, alwaysSendable);
  const { run, clearError } = send;
  const refused = useRef(false);
  const settled = useRef<Promise<void>>(Promise.resolve());

  // Every send and start of the tab runs here, so none leaves out the report
  // of its refusal.
  const start = useCallback(
    (work: () => Promise<void>) =>
      run(async () => {
        refused.current = false;
        try {
          await noted(work());
        } catch (caught) {
          refused.current = true;
          throw caught;
        }
      }),
    [run, noted],
  );
  const write = useCallback(
    (work: () => Promise<void>) => {
      const going = start(work);
      settled.current = settled.current.then(() => going);
    },
    [start],
  );
  const writeLater = useCallback(
    (work: () => Promise<void>) => {
      settled.current = settled.current.then(() =>
        refused.current ? undefined : start(work),
      );
    },
    [start],
  );
  const pressed = useCallback(() => {
    refused.current = false;
    clearError();
  }, [clearError]);
  return { send, write, writeLater, pressed };
}
