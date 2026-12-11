import { everyScope } from "../api/scopes";

import { controls, externalGlyphIn, freshVerifier } from "./desktop-sign-in";
import { stateDocumentViolations } from "./document-policy";
import {
  expect,
  freshEmail,
  open,
  openMagicLink,
  signIn,
  test,
} from "./harness";
import {
  approvalAddress,
  cliScope,
  exchangeCode,
  listenOnLoopback,
  loopback,
  parameter,
  recordAuthorizations,
  recordSchemes,
} from "./oauth-support";
import { expectScreenPolicy } from "./screen-policy";
import { admitLinkRequest } from "./sign-in-links";

/** Whether the page's tab is now at the CLI's loopback listener. */
function atLoopback(url: URL): boolean {
  return url.origin === new URL(loopback).origin;
}

test("a signed-out browser signs in first and comes back to the same approval page", async ({
  page,
}) => {
  const { challenge } = freshVerifier();
  const address = approvalAddress(challenge);
  const authorizations = recordAuthorizations(page);
  await page.goto(address);
  await page.waitForURL((url) => url.pathname === "/sign-in");
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(address);

  const email = freshEmail("approve-signed-out");
  await page.getByLabel("Email").fill(email);
  await admitLinkRequest(page, async () => {
    const sent = page.waitForResponse((answer) =>
      answer.url().endsWith("/v1/auth/magic-links"),
    );
    await page.getByTestId("email-entry").click();
    return sent;
  });
  await page.waitForURL(/auth\/email/);
  await openMagicLink(page, email);
  const back = new URL(page.url());
  expect(back.pathname + back.search).toBe(address);
  await expect(
    page.getByRole("heading", { level: 1, name: "Sign in to the Mokly CLI" }),
  ).toBeVisible();
  await expect(page.locator(".fo-account-detail")).toHaveText(
    "Signed in as " + email,
  );
  await expect(page.locator(".fo-access-list li")).toHaveText([
    "Projects: read",
    "Publications: read and publish",
  ]);
  await expect(controls(page)).toHaveText([
    "Allow",
    "Use another account",
    "Cancel",
  ]);
  // The client chose its device label, so the page never shows it.
  await expect(page.getByText("spec-laptop")).toHaveCount(0);
  await expect(page).toHaveTitle("Sign in to the CLI · Mokly");
  await expectScreenPolicy(page, "the approval page");
  expect(authorizations, "nothing is asked for until Allow").toEqual([]);
});

test("Allow hands the CLI's loopback a code that the token endpoint exchanges", async ({
  page,
}) => {
  const email = freshEmail("approve-allow");
  await signIn(page, email);
  const { verifier, challenge } = freshVerifier();
  const heard = await listenOnLoopback(page);
  const authorizations = recordAuthorizations(page);
  await open(page, approvalAddress(challenge));
  await page.getByTestId("allow").click();
  await page.waitForURL(atLoopback);

  expect(authorizations.map((request) => request.postDataJSON())).toEqual([
    {
      client_id: "mokly-cli",
      response_type: "code",
      redirect_uri: loopback,
      scope: cliScope,
      state: "cli-state",
      code_challenge: challenge,
      code_challenge_method: "S256",
      device_label: "spec-laptop",
    },
  ]);
  expect(heard).toHaveLength(1);
  expect(parameter(heard[0], "state")).toBe("cli-state");
  const code = parameter(heard[0], "code") ?? "";
  expect(/^[0-9a-f]{64}$/.test(code), "the redirect carries one code").toBe(
    true,
  );
  const exchanged = await exchangeCode(page, code, verifier);
  expect(exchanged.status).toBe(200);
  expect(exchanged.body).toMatchObject({
    token_type: "Bearer",
    scope: cliScope,
    account: email,
  });
});

test("Cancel answers access_denied at the loopback, and no code is issued", async ({
  page,
}) => {
  await signIn(page, freshEmail("approve-cancel"));
  const { challenge } = freshVerifier();
  const heard = await listenOnLoopback(page);
  const authorizations = recordAuthorizations(page);
  await open(page, approvalAddress(challenge));
  await page.getByTestId("cancel").click();
  await page.waitForURL(atLoopback);
  expect(heard).toEqual([loopback + "?error=access_denied&state=cli-state"]);
  expect(authorizations).toEqual([]);
});

test("a request no known client can answer shows the invalid state and asks nobody to sign in", async ({
  page,
}) => {
  const { challenge } = freshVerifier();
  const authorizations = recordAuthorizations(page);
  for (const address of [
    approvalAddress(challenge, { client_id: "other-cli" }),
    approvalAddress(challenge, {
      redirect_uri: "https://elsewhere.example/callback",
    }),
  ]) {
    await open(page, address);
    await expect(
      page.getByRole("heading", { level: 1, name: "This link isn’t valid" }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toContainText(
      "Start again from the Mokly CLI or app.",
    );
    await expect(controls(page)).toHaveCount(0);
    await expect(page.locator("details")).toHaveCount(0);
    expect(new URL(page.url()).pathname, address).toBe("/oauth/authorize");
    await expectScreenPolicy(page, address);
    expect(await page.evaluate(stateDocumentViolations)).toEqual([]);
  }
  expect(authorizations).toEqual([]);
});

test("the desktop app's approval hands it the code and keeps the done state", async ({
  page,
}) => {
  await signIn(page, freshEmail("approve-desktop"));
  const { challenge } = freshVerifier();
  const schemes = await recordSchemes(page);
  await open(
    page,
    approvalAddress(challenge, {
      client_id: "mokly-desktop",
      redirect_uri: undefined,
      scope: everyScope.join(" "),
      device_label: undefined,
    }),
  );
  await expect(page.locator(".fo-access-list li")).toHaveText([
    "Everything you can do in Mokly",
  ]);
  // The two controls that hand the answer to the app carry the external
  // glyph, and the one that stays in the browser does not.
  await expect(externalGlyphIn(page.getByTestId("allow"))).toHaveCount(1);
  await expect(externalGlyphIn(page.getByTestId("cancel"))).toHaveCount(1);
  await expect(
    page.getByTestId("use-another-account").locator("svg"),
  ).toHaveCount(0);

  await page.getByTestId("allow").click();
  await expect.poll(() => schemes.length).toBe(1);
  const handed = new URL(schemes[0]);
  expect(handed.protocol + "//" + handed.host + handed.pathname).toBe(
    "mokly://auth/desktop/callback",
  );
  expect(handed.searchParams.get("state")).toBe("cli-state");
  const code = handed.searchParams.get("code") ?? "";
  expect(/^[0-9a-f]{64}$/.test(code), "the address carries one code").toBe(
    true,
  );
  await expect(
    page.getByRole("heading", { level: 1, name: "Continue in the Mokly app" }),
  ).toBeVisible();
  await expect(page.locator(".fo-account-detail")).toHaveCount(0);
  await expect(controls(page)).toHaveText(["Open Mokly"]);
  await expectScreenPolicy(page, "the done state");
  const markup = await page.evaluate(() => document.documentElement.outerHTML);
  expect(markup.includes(code), "no part of the page holds the code").toBe(
    false,
  );

  await page.getByTestId("open-mokly").click();
  await expect.poll(() => schemes.length).toBe(2);
  expect(schemes[1] === schemes[0], "the same code again").toBe(true);
});
