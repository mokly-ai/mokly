import type { ReactNode } from "react";

import type { Session } from "../../api/types";
import type { SessionState } from "../../session/context";

/** The signed-in account shared by screen and viewer logic tests. */
export const signedIn: Session = {
  user: {
    id: "01994f10-0000-7000-8000-000000000011",
    name: "Person",
    email: "person@example.com",
    githubConnected: true,
    githubTokenUsable: true,
  },
  csrfToken: "csrf",
  workspaceIds: ["01994f10-0000-7000-8000-000000000044"],
};

/** The session provider, which holds nothing here. */
export function SessionProvider({ children }: { children: ReactNode }) {
  return children;
}

/** The session state, signed in from the first render. */
export function useSession() {
  const state: SessionState = { status: "signed-in", session: signedIn };
  const settled = async () => undefined;
  return { state, reload: settled, adopt: () => undefined, signOut: settled };
}
