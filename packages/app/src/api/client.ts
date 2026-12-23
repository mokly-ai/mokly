import createClient from "openapi-fetch";

import { apiOrigin, appOrigin } from "../config";
import { desktopOrigin, isDesktopShell } from "../navigation/desktop-shell";

import { desktopAccessToken } from "./desktop-auth";
import { asApiError, decodeApiError, transportError } from "./errors";
import type { paths } from "./generated/schema";

/** A correlation identifier for one request, echoed by the API. */
export function requestId(): string {
  const source = globalThis.crypto;
  if (source && typeof source.randomUUID === "function") {
    return source.randomUUID();
  }
  const bytes = new Uint8Array(16);
  source?.getRandomValues?.(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4).join(""),
    hex.slice(4, 6).join(""),
    hex.slice(6, 8).join(""),
    hex.slice(8, 10).join(""),
    hex.slice(10, 16).join(""),
  ].join("-");
}

let csrfToken = "";

/** The session owns the CSRF token; every mutation reads it from here. */
export function setCsrfToken(token: string): void {
  csrfToken = token;
}

/**
 * The header parameters an authorized mutation declares. `Origin` is in the
 * contract because the API requires it, but the browser sets it itself and
 * ignores a page that tries to; only the CSRF token is ours to send.
 */
export function mutationHeaders(): {
  "X-CSRF-Token": string;
  Origin: string;
} {
  return { "X-CSRF-Token": csrfToken, ...originHeader() };
}

/** The header parameter the public authentication commands declare. */
export function originHeader(): { Origin: string } {
  return { Origin: isDesktopShell() ? desktopOrigin : appOrigin };
}

/** The correlation header every request carries, echoed by the API. */
export function correlationHeader(id: string): { "x-request-id": string } {
  return { "x-request-id": id };
}

async function fetchDesktopRequest(
  request: Request,
  send: typeof fetch,
): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.delete("X-CSRF-Token");
  const token = await desktopAccessToken();
  if (token) headers.set("Authorization", "Bearer " + token);
  const canRefresh =
    token &&
    request.method === "GET" &&
    new URL(request.url).pathname === "/v1/session";
  const response = await send(
    new Request(canRefresh ? request.clone() : request, {
      headers,
      credentials: "omit",
    }),
  );
  if (!canRefresh || response.status !== 401) return response;
  const fresh = await desktopAccessToken(token);
  if (!fresh || fresh === token) return response;
  headers.set("Authorization", "Bearer " + fresh);
  return send(new Request(request, { headers, credentials: "omit" }));
}

let signedOut = false;

/** The session owns whether nobody is signed in; project requests read it. */
export function setSignedOut(value: boolean): void {
  signedOut = value;
}

/** The routes of one project, which a public project opens to anybody. */
const projectRoute =
  /^\/v1\/(?:projects|workspaces\/by-slug\/[^/]+\/projects)\//;

/**
 * Send one browser request. The API refuses a cookie whose session has ended,
 * also for a public project, and only the API can clear that cookie. So once
 * the session read says that nobody is signed in, a project's requests go
 * without it, as any other visitor's do.
 */
function fetchBrowserRequest(
  request: Request,
  send: typeof fetch,
): Promise<Response> {
  const anonymous =
    signedOut && projectRoute.test(new URL(request.url).pathname);
  return send(
    anonymous ? new Request(request, { credentials: "omit" }) : request,
  );
}

const send = globalThis.fetch;

/** The typed API client uses the browser session or the desktop bearer. */
export const api = createClient<paths>({
  baseUrl: apiOrigin,
  credentials: "include",
  fetch: (request) =>
    isDesktopShell()
      ? fetchDesktopRequest(request, send)
      : fetchBrowserRequest(request, send),
});

interface Outcome<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/** One call, given the correlation identifier it must send. */
export type Call<T> = (id: string) => Promise<Outcome<T>>;

/**
 * Turn one client call into the value it returned, or throw the typed failure
 * the screen branches on. The correlation identifier is generated here and
 * handed to the call, so the reference an error state shows is the one that
 * actually reached the API — including when nothing came back at all.
 */
export async function expectData<T>(call: Call<T>): Promise<T | undefined> {
  const correlation = requestId();
  let outcome: Outcome<T>;
  try {
    outcome = await call(correlation);
  } catch (caught) {
    throw asApiError(caught) ?? transportError(correlation);
  }
  if (!outcome.response.ok) {
    throw decodeApiError(outcome.error, outcome.response, correlation);
  }
  return outcome.data;
}

/** The same call when the operation must answer with a body. */
export async function expectBody<T>(call: Call<T>): Promise<T> {
  const correlation = requestId();
  let outcome: Outcome<T>;
  try {
    outcome = await call(correlation);
  } catch (caught) {
    throw asApiError(caught) ?? transportError(correlation);
  }
  if (!outcome.response.ok) {
    throw decodeApiError(outcome.error, outcome.response, correlation);
  }
  if (outcome.data === undefined) {
    throw transportError(correlation);
  }
  return outcome.data;
}
