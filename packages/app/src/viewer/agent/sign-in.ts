import { useCallback } from "react";

import { connectGitHub } from "../../data/auth";
import { currentReturnTo } from "../../navigation/return-to";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";

/**
 * The GitHub sign-in of a member whose token Mokly cannot use: GitHub's
 * authorization for the signed-in account, which comes back to the page the
 * reader is on. The write is done when the page leaves, so its control stays
 * busy until then.
 */
export function useGitHubSignIn(): { write: Write; start: () => void } {
  const write = useWrite(nothingToDo, alwaysSendable);
  const start = useCallback(
    () =>
      void write.run(async () => {
        const connection = await connectGitHub(currentReturnTo());
        write.leave("connect", connection);
      }),
    [write],
  );
  return { write, start };
}
