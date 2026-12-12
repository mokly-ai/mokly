import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { callbackLandings } from "../navigation/callback-input";

import { failWith } from "./api-responses";
import { freshVerifier, keepVerifier, keptVerifier } from "./desktop-sign-in";
import { stateDocumentViolations } from "./document-policy";
import { expect, freshEmail, open, signIn, test } from "./harness";
import { apiOrigin } from "./origins";
import { expectScreenPolicy } from "./screen-policy";

const landing = callbackLandings.desktop.route;

function unknownCode(): string {
  return randomBytes(32).toString("hex");
}

/** Every exchange the page sends. */
function countExchanges(page: Page): () => number {
  let sent = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url() === apiOrigin + "/v1/oauth/token"
    ) {
      sent += 1;
    }
  });
  return () => sent;
}

/**
 * One failed landing, as the shared problem state draws it: one alert that
 * announces the title, and Back to sign in as the only way on.
 */
async function expectFailed(page: Page, title: string): Promise<void> {
  await expect(
    page.getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
  const alert = page.getByRole("alert");
  await expect(alert).toHaveCount(1);
  await expect(alert.locator(".fo-sr-only")).toHaveText(title);
  await expect(page.locator("main").getByRole("button")).toHaveText([
    "Back to sign in",
  ]);
  await expectScreenPolicy(page, title);
  expect(await page.evaluate(stateDocumentViolations)).toEqual([]);
}

test("a landing without its verifier sends nothing", async ({ page }) => {
  const exchanges = countExchanges(page);
  // A window that is signed out has nothing to resume, so its sign-in expired.
  await page.goto(`${landing}?code=${unknownCode()}`);
  await expectFailed(page, "This sign-in has expired");
  await expect(page.locator("details")).toHaveCount(0);

  // The verifier is taken whether or not a code arrived, so a reload or a
  // later landing finds none.
  await open(page, "/sign-in");
  await keepVerifier(page, freshVerifier().verifier);
  await page.goto(landing);
  await expectFailed(page, "This sign-in has expired");
  await expect(page.locator("details")).toHaveCount(0);
  expect(await keptVerifier(page)).toBeNull();

  // A window that is signed in has nothing to finish, so it opens the
  // dashboard, which sends a new account on to its first workspace.
  await signIn(page, freshEmail("desktop-landing-signed-in"));
  await page.goto(`${landing}?code=${unknownCode()}`);
  await page.waitForURL((url) => url.pathname === "/new");
  expect(exchanges()).toBe(0);
});

test("a session read that fails while the landing waits offers to read it again", async ({
  page,
}) => {
  await failWith(page, "**/v1/session", "GET", "unavailable");
  await page.goto(`${landing}?code=${unknownCode()}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Mokly couldn’t load" }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(1);
  await page.unroute("**/v1/session");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "This sign-in has expired" }),
  ).toBeVisible();
});
