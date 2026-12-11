import type { ReactNode } from "react";

import type { AuthorizationInput, Session } from "../../../api/types";
import type { SessionState } from "../../../session/context";

/**
 * The stand-ins of `oauth-authorize-screen.test.ts`, which resolves each
 * import of `session/context.tsx` and `data/oauth.ts` to this module:
 *
 * - the reader is signed in as `signedIn`, and signing out resolves;
 * - an authorization runs `boundary.issueAuthorization`, which records each
 *   request it is sent.
 */

/** The session the screen reads. */
export const signedIn: Session = {
  user: {
    id: "01994f10-0000-7000-8000-000000000011",
    name: "Person",
    email: "person@example.com",
    githubConnected: true,
  },
  csrfToken: "csrf",
  workspaceIds: ["01994f10-0000-7000-8000-000000000044"],
};

/** What the authorization request answers, which a test replaces. */
export const boundary = {
  sent: [] as AuthorizationInput[],
  issueAuthorization: (): Promise<string> =>
    Promise.reject(new Error("no code")),
};

/** Put the boundary back at rest before the next test. */
export function settle(): void {
  boundary.sent.length = 0;
  boundary.issueAuthorization = () => Promise.reject(new Error("no code"));
}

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

/** The authorization request, answered by `boundary`. */
export function issueAuthorization(input: AuthorizationInput): Promise<string> {
  boundary.sent.push(input);
  return boundary.issueAuthorization();
}
