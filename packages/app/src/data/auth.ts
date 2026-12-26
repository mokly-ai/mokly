import {
  api,
  correlationHeader,
  expectBody,
  mutationHeaders,
  originHeader,
} from "../api/client";
import type {
  Connection,
  GoogleCallback,
  GoogleConnection,
  MagicLinkResult,
  PreviewSignIn,
  Session,
  SessionIssued,
  User,
} from "../api/types";
import { isDesktopShell } from "../navigation/desktop-shell";

export async function readSession(): Promise<Session> {
  const session = await expectBody((id) =>
    api.GET("/v1/session", { headers: correlationHeader(id) }),
  );
  if (!isDesktopShell() && !("csrfToken" in session)) {
    throw new Error("The browser session has no CSRF token.");
  }
  return session;
}

/** Ask the API to send a sign-in link; the answer never reveals an account. */
export function sendMagicLink(input: {
  email: string;
  returnTo?: string;
}): Promise<MagicLinkResult> {
  return expectBody((id) =>
    api.POST("/v1/auth/magic-links", {
      params: { header: originHeader() },
      headers: correlationHeader(id),
      body: input,
    }),
  );
}

/** Consume a one-use link, issuing the session cookie and its destination. */
export function verifyMagicLink(token: string): Promise<SessionIssued> {
  return expectBody((id) =>
    api.POST("/v1/auth/callback", {
      params: { header: originHeader() },
      headers: correlationHeader(id),
      body: { token },
    }),
  );
}

/**
 * Exchange the preview password for a session of the shared account, issuing
 * the session cookie and its destination.
 */
export function exchangePreviewPassword(
  input: PreviewSignIn,
): Promise<SessionIssued> {
  return expectBody((id) =>
    api.POST("/v1/auth/preview", {
      params: { header: originHeader() },
      headers: correlationHeader(id),
      body: input,
    }),
  );
}

/** Start GitHub sign-in without requiring an existing Mokly session. */
export function startGitHubSignIn(returnTo: string): Promise<Connection> {
  return expectBody((id) =>
    api.POST("/v1/auth/github", {
      params: { header: originHeader() },
      headers: correlationHeader(id),
      body: { returnTo },
    }),
  );
}

/**
 * Start Google sign-in, which needs no Mokly session and no CSRF token. The
 * caller keeps the answer's state and verifier in its tab, then leaves for its
 * `authorizeUrl`.
 */
export function startGoogleSignIn(returnTo: string): Promise<GoogleConnection> {
  return expectBody((id) =>
    api.POST("/v1/auth/google", {
      params: { header: originHeader() },
      headers: correlationHeader(id),
      body: { returnTo },
    }),
  );
}

/** Complete Google sign-in with Origin only, issuing a new session. */
export function verifyGoogleSignIn(
  input: GoogleCallback,
): Promise<SessionIssued> {
  return expectBody((id) =>
    api.POST("/v1/auth/google/callback", {
      params: { header: originHeader() },
      headers: correlationHeader(id),
      body: input,
    }),
  );
}

/** Start GitHub identity authorization for the signed-in account. */
export function connectGitHub(returnTo: string): Promise<Connection> {
  return expectBody((id) =>
    api.POST("/v1/github/connection", {
      params: { header: mutationHeaders() },
      headers: correlationHeader(id),
      body: { returnTo },
    }),
  );
}

/**
 * Start App installation for a workspace the reader administers. Without a
 * candidate the answer is GitHub's install page; with `installationId`, an
 * installation that arrived from GitHub with no flow behind it, the flow
 * starts with that candidate recorded and the answer is GitHub's
 * authorization page.
 */
export function installGitHubApp(input: {
  workspaceId: string;
  returnTo: string;
  installationId?: number;
}): Promise<Connection> {
  return expectBody((id) =>
    api.POST("/v1/github/installations", {
      params: { header: mutationHeaders() },
      headers: correlationHeader(id),
      body: input,
    }),
  );
}

/** Exchange a GitHub user callback, with CSRF for session-bound purposes. */
export function verifyGitHubCallback(
  input: { code: string; state: string; codeVerifier: string },
  sessionBound: boolean,
): Promise<SessionIssued> {
  return expectBody((id) =>
    api.POST("/v1/auth/github/callback", {
      params: {
        header: sessionBound ? mutationHeaders() : originHeader(),
      },
      headers: correlationHeader(id),
      body: input,
    }),
  );
}

/** Validate a GitHub App setup return and start its user authorization. */
export function completeGitHubInstallation(input: {
  installationId: number;
  state: string;
  codeVerifier: string;
}): Promise<Connection> {
  return expectBody((id) =>
    api.POST("/v1/github/installations/callback", {
      params: { header: mutationHeaders() },
      headers: correlationHeader(id),
      body: input,
    }),
  );
}

/** Change the signed-in person's display name. */
export function updateAccount(name: string): Promise<User> {
  return expectBody((id) =>
    api.PATCH("/v1/account", {
      params: { header: mutationHeaders() },
      headers: correlationHeader(id),
      body: { name },
    }),
  );
}
