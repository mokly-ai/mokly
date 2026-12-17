import { useCallback, useRef, useState } from "react";

import {
  keptDesktopSignIn,
  openDesktopApproval,
  startDesktopSignIn,
} from "./desktop-sign-in";

/**
 * The desktop window's sign-in: a press opens the approval page in the
 * browser for the flow that this tab keeps, or starts a flow with `returnTo`
 * as the page that the window returns to. The window stays where it is.
 * `waiting` says whether the tab keeps a flow.
 */
export function useDesktopSignIn(returnTo: string) {
  // The flow is read from the tab, so
  // a reload keeps waiting, because the page opened for it can still answer;
  // the landing takes it when it exchanges a code, and with it the waiting.
  const [kept, setKept] = useState(keptDesktopSignIn);
  // One open at a time: a second press while a challenge is computed would
  // replace the verifier the first page was opened for.
  const opening = useRef(false);

  const press = useCallback(() => {
    if (opening.current) return;
    opening.current = true;
    const opened =
      kept === undefined
        ? startDesktopSignIn(returnTo)
        : openDesktopApproval(kept).then(() => kept);
    void opened
      .then(setKept, () => undefined)
      .finally(() => {
        opening.current = false;
      });
  }, [kept, returnTo]);

  return { press, waiting: kept !== undefined };
}
