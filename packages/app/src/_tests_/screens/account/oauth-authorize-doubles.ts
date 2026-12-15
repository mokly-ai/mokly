import type { AuthorizationInput } from "../../../api/types";
export {
  SessionProvider,
  signedIn,
  useSession,
} from "../../session/signed-in-doubles";

/**
 * The stand-ins of `oauth-authorize-screen.test.ts`, which resolves each
 * import of `session/context.tsx` and `data/oauth.ts` to this module:
 *
 * - the reader is signed in as `signedIn`, and signing out resolves;
 * - an authorization runs `boundary.issueAuthorization`, which records each
 *   request it is sent.
 */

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

/** The authorization request, answered by `boundary`. */
export function issueAuthorization(input: AuthorizationInput): Promise<string> {
  boundary.sent.push(input);
  return boundary.issueAuthorization();
}
