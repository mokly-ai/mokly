import type { ApiReason } from "../../../api/reasons";
import { apiFailure } from "../../api-responses";
import { session } from "../../session/fixture";

/** The tab's origin, which the application takes as its own. */
export const tabOrigin = "https://app.example.test";

/** The state and the verifier of the trip that each test starts. */
export const state = "a".repeat(64);
export const verifier = "b".repeat(64);

/** A Google return of that trip with a code. */
export const valid = `code=provider-code&state=${state}`;

/** The request ID of every refusal below, which its Details name. */
export const requestId = "01994f10-0000-7000-8000-0000000000bb";

/** One request the application sent, as the API received it. */
export interface Received {
  method: string;
  path: string;
  origin: string | null;
  csrfToken: string | null;
  body: unknown;
  /** The tab's address when the request left. */
  address: string;
}

/** One answer of the API double. */
export type Answer = () => Response | Promise<Response>;

function envelope(status: number, body: string): Answer {
  return () =>
    new Response(body, {
      status,
      headers: { "content-type": "application/json" },
    });
}

/** The API's answer for one reason, as the protocol records it. */
export function refusal(reason: ApiReason): Answer {
  const { status, body } = apiFailure(reason);
  return envelope(status, body);
}

/** A refusal with a reason that this client does not know. */
export const unknownRefusal: Answer = envelope(
  409,
  JSON.stringify({
    error: {
      code: "failed-precondition",
      reason: "google-something-new",
      message: "Refused.",
      request_id: requestId,
    },
  }),
);

/** A session issued with the destination that the API stored. */
export function issued(returnTo: string): Answer {
  return envelope(200, JSON.stringify({ session: session(false), returnTo }));
}

/** A session read of a signed-out tab. */
export const signedOut: Answer = refusal("unauthenticated");

/**
 * The API, through the `fetch` that the client takes when its module first
 * loads: each session read takes the next of `sessions`, signed out once they
 * run out, and the Google callback answers `callback`.
 */
export const api = {
  received: [] as Received[],
  sessions: [] as Answer[],
  callback: issued("/dashboard") as Answer,
  reset() {
    api.received.length = 0;
    api.sessions = [];
    api.callback = issued("/dashboard");
  },
  /** The requests sent to one path. */
  to(path: string): Received[] {
    return api.received.filter((request) => request.path === path);
  },
};

globalThis.fetch = async (input: RequestInfo | URL) => {
  const request = input instanceof Request ? input : new Request(input);
  const { pathname } = new URL(request.url);
  api.received.push({
    method: request.method,
    path: pathname,
    origin: request.headers.get("origin"),
    csrfToken: request.headers.get("x-csrf-token"),
    body: request.method === "POST" ? await request.json() : undefined,
    address: window.location.href,
  });
  if (pathname === "/v1/session") return (api.sessions.shift() ?? signedOut)();
  if (pathname === "/v1/auth/google/callback") return api.callback();
  return new Response(null, { status: 404 });
};

/**
 * Each local refusal of the landing's input: whether the tab holds the
 * record of `state`, and the query Google returned.
 */
export const localFailures: readonly {
  row: string;
  query: string;
  record: boolean;
}[] = [
  { row: "no record", query: valid, record: false },
  { row: "no state", query: "code=provider-code", record: true },
  {
    row: "a duplicate state",
    query: `code=provider-code&state=${state}&state=${state}`,
    record: true,
  },
  {
    row: "a mismatched state",
    query: `code=provider-code&state=${"e".repeat(64)}`,
    record: true,
  },
  {
    row: "a provider error",
    query: `error=access_denied&state=${state}`,
    record: true,
  },
  { row: "no code", query: `state=${state}`, record: true },
  { row: "an empty code", query: `code=&state=${state}`, record: true },
  {
    row: "a too long code",
    query: `code=${"x".repeat(1025)}&state=${state}`,
    record: true,
  },
];

/**
 * Each refused callback, and the title, the line under it, if any, and the
 * action of the landing's table.
 */
export const refusals: readonly {
  reason: string;
  answer: Answer;
  title: string;
  line?: string;
  action: string;
}[] = [
  ...(
    [
      [
        "google-auth-invalid",
        "Google sign-in didn’t finish",
        "Back to sign in",
      ],
      [
        "google-identity-conflict",
        "Your Mokly account uses another Google account",
        "Back to sign in",
      ],
      [
        "operation-unavailable",
        "Google sign-in opens soon",
        "Continue with email",
      ],
      ["sign-ups-closed", "New accounts are closed for now", "Back to sign in"],
      ["unavailable", "Google sign-in failed", "Back to sign in"],
      ["internal-error", "Google sign-in failed", "Back to sign in"],
      ["rate-limited", "Google sign-in failed", "Back to sign in"],
    ] as const satisfies readonly (readonly [ApiReason, string, string])[]
  ).map(([reason, title, action]) => ({
    reason,
    answer: refusal(reason),
    title,
    action,
  })),
  {
    reason: "google-email-unverified",
    answer: refusal("google-email-unverified"),
    title: "Google sign-in failed",
    line: "Verify your email address with Google or sign in by email.",
    action: "Back to sign in",
  },
  {
    reason: "an unrecognized reason",
    answer: unknownRefusal,
    title: "Google sign-in failed",
    action: "Back to sign in",
  },
];
