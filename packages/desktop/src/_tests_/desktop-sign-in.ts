import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { hostname } from "node:os";
import { promisify } from "node:util";

import { expect } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";

import { keptVerifier } from "../../../app/src/_tests_/desktop-sign-in";
import {
  recordAuthorizations,
  recordSchemes,
} from "../../../app/src/_tests_/oauth-support";
import { apiOrigin, appOrigin } from "../../../app/src/_tests_/origins";
import { mailedLink } from "../../../app/src/_tests_/sign-in-links";
import { everyScope } from "../../../app/src/api/scopes";

import { captureOpener, opened, screenshot } from "./shell";

/** Press the real window action and capture what its system-browser opener receives. */
export async function startSignIn(
  electron: ElectronApplication,
  page: Page,
): Promise<{ approval: URL; verifier: string }> {
  await captureOpener(electron);
  await page.getByRole("button", { name: "Continue in browser" }).click();
  await expect.poll(() => opened(electron)).toHaveLength(1);
  const [address] = await opened(electron);
  const approval = new URL(address);
  expect(approval.origin).toBe(appOrigin);
  expect(approval.pathname).toBe("/oauth/authorize");
  const verifier = await keptVerifier(page);
  if (verifier === null)
    throw new Error("The window did not keep its verifier");
  expect(Object.fromEntries(approval.searchParams)).toEqual({
    client_id: "mokly-desktop",
    redirect_uri: "mokly://auth/desktop/callback",
    response_type: "code",
    scope: everyScope.join(" "),
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    device_label: hostname(),
  });
  await page.getByRole("button", { name: "Open browser again" }).click();
  await expect.poll(() => opened(electron)).toEqual([address, address]);
  return { approval, verifier };
}

/** Sign the separate browser in and answer the approval page's scheme return. */
export async function browserReturn(
  browser: Page,
  email: string,
  approval: URL,
  action: "Allow" | "Cancel" = "Allow",
): Promise<string> {
  await browser.context().clearCookies();
  await browser.goto(appOrigin + "/sign-up");
  await browser.getByLabel("Email").fill(email);
  const sent = browser.waitForResponse(apiOrigin + "/v1/auth/magic-links");
  await browser.getByTestId("email-entry").click();
  expect((await sent).status()).toBe(202);
  const link = await mailedLink(email);
  expect(new URL(link).search).toBe("");
  await browser.goto(link);
  await browser.waitForURL(appOrigin + "/new");
  const schemes = await recordSchemes(browser);
  const authorizations = recordAuthorizations(browser);
  await browser.goto(approval.href);
  await expect(
    browser.getByRole("button", { name: action, exact: true }),
  ).toBeVisible();
  await screenshot(browser, "browser-handoff");
  await browser.getByRole("button", { name: action, exact: true }).click();
  await expect.poll(() => schemes.length).toBe(1);
  if (action === "Cancel") {
    expect(authorizations).toHaveLength(0);
    expect(new URL(schemes[0]).searchParams.get("error")).toBe("access_denied");
  } else {
    expect(authorizations).toHaveLength(1);
    expect(authorizations[0].postDataJSON()).toEqual(
      Object.fromEntries(approval.searchParams),
    );
    expect(
      /^[0-9a-f]{64}$/.test(new URL(schemes[0]).searchParams.get("code") ?? ""),
    ).toBe(true);
  }
  return schemes[0];
}

/** Observe the shell's OAuth calls without collecting their bodies. */
export async function watchOAuth(electron: ElectronApplication) {
  await electron.evaluate(({ session }, origin) => {
    const sent = new Map<number, string | undefined>();
    const calls: { path: string; status: number; origin?: string }[] = [];
    Reflect.set(globalThis, "oauthCalls", calls);
    const filter = { urls: [origin + "/v1/oauth/*"] };
    session.defaultSession.webRequest.onBeforeSendHeaders(
      filter,
      (request, done) => {
        const header = Object.entries(request.requestHeaders).find(
          ([name]) => name.toLowerCase() === "origin",
        );
        sent.set(request.id, header?.[1]);
        done({ requestHeaders: request.requestHeaders });
      },
    );
    session.defaultSession.webRequest.onCompleted(filter, (request) => {
      if (request.method === "POST")
        calls.push({
          path: new URL(request.url).pathname,
          status: request.statusCode,
          origin: sent.get(request.id),
        });
    });
  }, apiOrigin);
  return () =>
    electron.evaluate(
      () =>
        (
          globalThis as typeof globalThis & {
            oauthCalls: { path: string; status: number; origin?: string }[];
          }
        ).oauthCalls,
    );
}

/** A real second launch delivers its argument while the requesting tab keeps its verifier. */
export async function launchHandoff(
  electron: ElectronApplication,
  profile: string,
  address: string,
): Promise<void> {
  try {
    await promisify(execFile)(
      electron.process().spawnfile,
      ["--no-sandbox", ".", `--user-data-dir=${profile}`, address],
      { cwd: process.cwd(), env: process.env },
    );
  } catch {
    throw new Error("The desktop handoff launch failed");
  }
}
