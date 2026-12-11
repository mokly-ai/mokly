import type { Page, Request } from "@playwright/test";

import { apiOrigin } from "./origins";

/**
 * The support of the OAuth specs: the approval page's address as a client
 * opens it, a stand-in for the CLI's loopback listener, the authorization
 * requests and app hand-overs a page makes, and the token exchange the CLI
 * makes with the code it receives.
 */

/** The loopback redirect of the CLI in these specs. */
export const loopback = "http://127.0.0.1:41926/callback";

/** The scopes `mokly login` asks for when `--scope` asks for nothing more. */
export const cliScope = "projects:read publications:read publish";

/** An approval page address, as `mokly login` opens it, with changes. */
export function approvalAddress(
  challenge: string,
  changes: Record<string, string | undefined> = {},
): string {
  const query = new URLSearchParams();
  const values: Record<string, string | undefined> = {
    response_type: "code",
    client_id: "mokly-cli",
    redirect_uri: loopback,
    scope: cliScope,
    state: "cli-state",
    code_challenge: challenge,
    code_challenge_method: "S256",
    device_label: "spec-laptop",
    ...changes,
  };
  for (const [name, value] of Object.entries(values))
    if (value !== undefined) query.set(name, value);
  return "/oauth/authorize?" + query.toString();
}

/**
 * Answer the CLI's loopback in place of its listener, with a page of its own
 * as the listener does, and record each address the browser opens there.
 */
export async function listenOnLoopback(page: Page): Promise<string[]> {
  const heard: string[] = [];
  await page.route(new URL(loopback).origin + "/**", async (route) => {
    heard.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><title>Mokly CLI</title><p>Return to your terminal.</p>",
    });
  });
  return heard;
}

/** Every authorization the page asks the API for, in order. */
export function recordAuthorizations(page: Page): Request[] {
  const requests: Request[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url() === apiOrigin + "/v1/oauth/authorizations"
    )
      requests.push(request);
  });
  return requests;
}

/**
 * Every address the page asks its own tab to open with the desktop app's
 * scheme. The browser hands such an address to the operating system and the
 * page stays where it is, so the request is all there is to observe.
 */
export async function recordSchemes(page: Page): Promise<string[]> {
  const schemes: string[] = [];
  const session = await page.context().newCDPSession(page);
  await session.send("Page.enable");
  session.on("Page.frameRequestedNavigation", (event) => {
    if (event.url.startsWith("mokly:")) schemes.push(event.url);
  });
  return schemes;
}

/** The one value of one parameter of an address, or nothing. */
export function parameter(address: string, name: string): string | null {
  return new URL(address).searchParams.get(name);
}

/** Exchange a code at the token endpoint with its verifier, as the CLI does. */
export async function exchangeCode(
  page: Page,
  code: string,
  verifier: string,
  redirectUri = loopback,
): Promise<{ status: number; body: unknown }> {
  const answer = await page.request.post(apiOrigin + "/v1/oauth/token", {
    form: {
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: "mokly-cli",
      code_verifier: verifier,
    },
  });
  return { status: answer.status(), body: (await answer.json()) as unknown };
}
