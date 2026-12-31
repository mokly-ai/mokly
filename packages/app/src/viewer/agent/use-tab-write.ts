import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { asApiError, unexpectedError } from "../../api/errors";
import type { ApiError } from "../../api/errors";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";

import { holdsNotice, sendRefusal, useNotedSend } from "./refusals";
import type { Refusals, Spent } from "./state";

/** The refusals of one branch's tab, which a branch change resets. */
interface BranchRefusals {
  scope: string;
  refusals: Refusals;
}

/** The one write of the Agent tab, which each of its places sends through. */
export interface TabWrite {
  /** The write, which holds no refusal itself. */
  send: Write;
  /** The refusal or failure of the last send of each place. */
  refusals: Refusals;
  /**
   * Send from the place of the key, and answer whether the send began: nothing
   * goes while another send works. `seen` are the refusals at the reader's
   * press. The place's own goes as its send begins, and those of the other
   * places stay. `work` calls `taken` for each message that Mokly takes, which
   * ends the notices of the other places, because a login or a sandbox can run
   * the message. A refusal that came after the press stays through both,
   * because the reader may not have seen it. `sameVisit` says whether the
   * reader stayed on the branch since the press: a return is a new visit.
   */
  write: (
    key: string,
    work: (taken: () => void, sameVisit: () => boolean) => Promise<void>,
    seen: Refusals,
  ) => boolean;
  /** Forget the refusal of a place. */
  forget: (key: string) => void;
  /** Forget the refusal of each place whose message no login could run. */
  forgetNoLogin: () => void;
}

/** The refusals that `stays` keeps. */
function keep(
  refusals: Refusals,
  stays: (error: ApiError, key: string) => boolean,
): Refusals {
  return Object.fromEntries(
    Object.entries(refusals).filter(([key, error]) => stays(error, key)),
  );
}

export function useTabWrite(
  scope: string,
  onSpent: (spent: Spent) => void,
): TabWrite {
  const noted = useNotedSend(onSpent);
  // Send refuses a blank message itself, so the write can always be sent.
  const send = useWrite(nothingToDo, alwaysSendable);
  const { run } = send;
  const [stored, setStored] = useState<BranchRefusals>({ scope, refusals: {} });
  // The visit of the branch, so that the answer to a send of an earlier visit
  // changes nothing.
  const visit = useRef({});

  useEffect(() => {
    visit.current = {};
    setStored((current) =>
      current.scope === scope ? current : { scope, refusals: {} },
    );
  }, [scope]);

  const change = useCallback(
    (next: (refusals: Refusals) => Refusals) =>
      setStored((current) => ({
        scope,
        refusals: next(current.scope === scope ? current.refusals : {}),
      })),
    [scope],
  );
  const forget = useCallback(
    (key: string) => change((all) => keep(all, (_, other) => other !== key)),
    [change],
  );
  const forgetNoLogin = useCallback(
    () =>
      change((all) =>
        keep(all, (error) => sendRefusal(error)?.kind !== "no-login"),
      ),
    [change],
  );

  // Every send and start of the tab runs here, so none leaves out the report
  // of its refusal.
  const write = useCallback<TabWrite["write"]>(
    (key, work, seen) => {
      let began = false;
      void run(async () => {
        began = true;
        const from = visit.current;
        const sameVisit = () => visit.current === from;
        const answered: typeof change = (next) => {
          if (sameVisit()) change(next);
        };
        const taken = () =>
          answered((all) =>
            keep(
              all,
              (error, other) => !holdsNotice(error) || seen[other] !== error,
            ),
          );
        change((all) =>
          keep(all, (error, other) => other !== key || seen[key] !== error),
        );
        try {
          await noted(work(taken, sameVisit));
        } catch (caught) {
          const error = asApiError(caught) ?? unexpectedError();
          answered((all) => ({ ...all, [key]: error }));
        }
      });
      return began;
    },
    [run, noted, change],
  );

  const refusals = useMemo(
    () => (stored.scope === scope ? stored.refusals : {}),
    [stored, scope],
  );
  return { send, refusals, write, forget, forgetNoLogin };
}
