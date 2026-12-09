import type { ReactNode } from "react";

import type { Session } from "../../api/types";
import type { SessionState } from "../../session/context";

/**
 * The session that `screens.test.ts` renders the operator screens for. That
 * test resolves `session/context.tsx` to this module, so each screen reads a
 * reader who is signed in from the first render, an operator or not as
 * `reader.operator` says.
 */
export const reader = { operator: true };

function session(): Session {
  return {
    user: {
      id: "01994f10-0000-7000-8000-0000000000a1",
      name: "Operator",
      email: "operator@example.com",
      githubConnected: false,
    },
    csrfToken: "csrf",
    workspaceIds: [],
    operator: reader.operator,
  };
}

/** The session provider, which holds nothing here. */
export function SessionProvider({ children }: { children: ReactNode }) {
  return children;
}

/** The session state, signed in from the first render. */
export function useSession() {
  const state: SessionState = { status: "signed-in", session: session() };
  const settled = async () => undefined;
  return { state, reload: settled, adopt: () => undefined, signOut: settled };
}
