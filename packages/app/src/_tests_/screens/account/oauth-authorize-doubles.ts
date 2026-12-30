import type {
  AuthorizationCode,
  AuthorizationInput,
  OutsideApp,
} from "../../../api/types";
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
 *   request it is sent;
 * - a read of an outside app runs `boundary.readOutsideApp`.
 */

/** What each request answers, which a test replaces. */
export const boundary = {
  sent: [] as AuthorizationInput[],
  issueAuthorization: (): Promise<AuthorizationCode> =>
    Promise.reject(new Error("no code")),
  reads: [] as [clientId: string, redirectUri: string][],
  readOutsideApp: (): Promise<OutsideApp> =>
    Promise.reject(new Error("no app")),
};

/** Put the boundary back at rest before the next test. */
export function settle(): void {
  boundary.sent.length = 0;
  boundary.issueAuthorization = () => Promise.reject(new Error("no code"));
  boundary.reads.length = 0;
  boundary.readOutsideApp = () => Promise.reject(new Error("no app"));
}

/** The authorization request, answered by `boundary`. */
export function issueAuthorization(
  input: AuthorizationInput,
): Promise<AuthorizationCode> {
  boundary.sent.push(input);
  return boundary.issueAuthorization();
}

/** The read of an outside app, answered by `boundary`. */
export function readOutsideApp(
  clientId: string,
  redirectUri: string,
): Promise<OutsideApp> {
  boundary.reads.push([clientId, redirectUri]);
  return boundary.readOutsideApp();
}
