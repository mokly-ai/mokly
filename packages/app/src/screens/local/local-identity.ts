import { useSession } from "../../session/context";
import type { AccountActions } from "../../viewer/account-menu";
import type { LocalIdentity } from "../../viewer/local/local-bar";
import { accountLabel } from "../viewer/slots";

/**
 * Who the bar's end names, from the session read: the reader's avatar while
 * signed in, Sign in while signed out, the avatar's waiting form while the
 * read runs, and no identity after the read failed.
 */
export function useLocalIdentity(
  actions: AccountActions,
  onSignIn: () => void,
): LocalIdentity {
  const { state } = useSession();
  switch (state.status) {
    case "signed-in":
      return {
        kind: "signed-in",
        reader: accountLabel(state.session.user),
        actions,
      };
    case "signed-out":
      return { kind: "signed-out", onSignIn };
    case "loading":
      return { kind: "waiting" };
    case "error":
      return { kind: "none" };
  }
}
