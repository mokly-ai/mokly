import { useCallback, useRef, useState } from "react";

import { keptDesktopSignIn, openDesktopSignIn } from "./desktop-sign-in";

/**
 * The desktop window's sign-in: a press opens the approval page in the
 * browser with `returnTo` as the page that the window returns to. The window
 * stays where it is. The press reads the flow that the tab keeps at that
 * moment, so a press keeps the window's one flow and gives it this return.
 * `waiting` says whether the tab keeps a flow.
 */
export function useDesktopSignIn(returnTo: string) {
  // The flow is read from the tab, so
  // a reload keeps waiting, because the page opened for it can still answer;
  // the landing takes it when it exchanges a code, and with it the waiting.
  const [kept, setKept] = useState(keptDesktopSignIn);
  // One open at a time: a second press while a challenge is computed would
  // open a second approval page for the same flow.
  const opening = useRef(false);

  const press = useCallback(() => {
    if (opening.current) return;
    opening.current = true;
    void openDesktopSignIn(returnTo)
      .then(setKept, () => undefined)
      .finally(() => {
        opening.current = false;
      });
  }, [returnTo]);

  return { press, waiting: kept !== undefined };
}
