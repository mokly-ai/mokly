import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import {
  codeVerifier,
  flowKeys,
  githubState,
  seedFlow,
  storedFlow,
} from "../../../app/src/_tests_/auth-callbacks";
import {
  freshVerifier,
  keepVerifier,
  keptVerifier,
} from "../../../app/src/_tests_/desktop-sign-in";
import { freshEmail, ready } from "../../../app/src/_tests_/harness";
import { apiOrigin, appOrigin } from "../../../app/src/_tests_/origins";
import { DESKTOP_ORIGIN } from "../origin.js";

import { expectShareClipboard } from "./clipboard";
import {
  browserReturn,
  launchHandoff,
  startSignIn,
  watchOAuth,
} from "./desktop-sign-in";
import { test } from "./profile-run";
import {
  captureOpener,
  deliverHandoff,
  expectSafeNavigationDiagnostic,
  follow,
  opened,
  screenshot,
  signedInEmail,
} from "./shell";
import { viewerProof } from "./viewer";

test("the bundled shell keeps its origin, session, navigation and catalogue boundary", async ({
  page: browser,
  shell,
}) => {
  let electron = await shell.open();
  let page = await electron.firstWindow();
  await expect(
    page.getByRole("button", { name: "Continue in browser" }),
  ).toBeVisible();
  const destination = "/new?source=desktop%2Fapp";
  await page.goto(
    DESKTOP_ORIGIN + "/sign-up?returnTo=" + encodeURIComponent(destination),
  );
  const oauthCalls = await watchOAuth(electron);
  const cancelled = await startSignIn(electron, page);
  const refusal = await browserReturn(
    browser,
    freshEmail("desktop-cancel"),
    cancelled.approval,
    "Cancel",
  );
  await deliverHandoff(electron, refusal);
  await expect(
    page.getByRole("button", { name: "Continue in browser" }),
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(destination);
  expect(await keptVerifier(page)).toBeNull();
  expect(await oauthCalls()).toEqual([]);

  const { approval, verifier } = await startSignIn(electron, page);
  const email = freshEmail("electron");
  const handoff = await browserReturn(browser, email, approval);
  const sessionRead = page.waitForResponse(
    (response) =>
      response.url() === apiOrigin + "/v1/session" && response.status() === 200,
  );
  await launchHandoff(electron, shell.profile, handoff);
  const read = await sessionRead;
  const headers = await read.request().allHeaders();
  expect(headers.origin).toBe(DESKTOP_ORIGIN);
  expect(/^Bearer mka_[0-9a-f]{64}$/.test(headers.authorization ?? "")).toBe(
    true,
  );
  expect(headers.cookie).toBeUndefined();
  expect(read.headers()["access-control-allow-origin"]).toBe(DESKTOP_ORIGIN);
  expect(await oauthCalls()).toEqual([
    {
      path: "/v1/oauth/token",
      status: 200,
      origin: DESKTOP_ORIGIN,
    },
  ]);
  await page.waitForURL(DESKTOP_ORIGIN + destination);
  expect(await keptVerifier(page)).toBeNull();
  const history = await electron.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]
      .webContents.navigationHistory.getAllEntries()
      .map((entry) =>
        entry.url === "about:blank" ? entry.url : new URL(entry.url).pathname,
      ),
  );
  expect(history).not.toContain("about:blank");
  expect(history).not.toContain("/sign-in");
  expect(history).not.toContain("/sign-up");
  expect(history).not.toContain("/auth/desktop/callback");
  await ready(page);
  expect(await signedInEmail(page, apiOrigin)).toBe(email);
  const cookies = await electron.context().cookies(apiOrigin);
  expect(cookies.some((cookie) => cookie.name === "mkc_session")).toBe(false);
  const refreshPath = resolve(shell.profile, "oauth-refresh");
  const saved = await readFile(refreshPath);
  expect(saved.includes("mkr_")).toBe(false);
  const storedForApi = await electron.evaluate(
    ({ safeStorage }, { bytes, origin }) => {
      const decrypted = safeStorage.decryptString(Buffer.from(bytes));
      const prefix = origin + "\n";
      return (
        decrypted.startsWith(prefix) &&
        /^mkr_[0-9a-f]{64}$/.test(decrypted.slice(prefix.length))
      );
    },
    { bytes: [...saved], origin: apiOrigin },
  );
  expect(storedForApi).toBe(true);
  await screenshot(page, "signed-in");
  await electron.context().addCookies([
    {
      name: "mkc_session",
      value: "legacy-cookie",
      url: apiOrigin,
      secure: true,
      httpOnly: true,
      sameSite: "None",
    },
  ]);
  await electron.close();
  electron = await shell.open();
  page = await electron.firstWindow();
  await ready(page);
  expect(await signedInEmail(page, apiOrigin)).toBe(email);
  expect(
    (await electron.context().cookies(apiOrigin)).some(
      (cookie) => cookie.name === "mkc_session",
    ),
  ).toBe(false);
  expect((await readFile(refreshPath)).equals(saved)).toBe(false);

  await page.waitForURL(DESKTOP_ORIGIN + "/new");

  const recoveryEmail = freshEmail("electron-recovery");
  const resumedCalls = await watchOAuth(electron);
  await keepVerifier(page, verifier, destination);
  await deliverHandoff(electron, handoff);
  await expect(
    page.getByRole("heading", {
      name: "This sign-in has expired",
      exact: true,
    }),
  ).toBeVisible();
  expect(await resumedCalls()).toEqual([
    {
      path: "/v1/oauth/token",
      status: 400,
      origin: DESKTOP_ORIGIN,
    },
  ]);
  await expect(page.getByText("Details", { exact: true })).toBeVisible();
  expect(page.url()).toBe(DESKTOP_ORIGIN + "/auth/desktop/callback");
  await page.evaluate(() => {
    Object.assign(globalThis, { desktopHandoffDocument: true });
  });
  // The failed landing consumes its verifier. Arrange the next sign-in without leaving it.
  const recovery = freshVerifier();
  await keepVerifier(page, recovery.verifier, destination);
  const recoveryApproval = new URL(approval);
  recoveryApproval.searchParams.set("code_challenge", recovery.challenge);
  const recoveryReturn = await browserReturn(
    browser,
    recoveryEmail,
    recoveryApproval,
  );
  await deliverHandoff(electron, recoveryReturn);
  await page.waitForURL(DESKTOP_ORIGIN + destination);
  expect(await signedInEmail(page, apiOrigin)).toBe(recoveryEmail);
  expect(
    await page.evaluate(() => "desktopHandoffDocument" in globalThis),
  ).toBe(false);

  const projectPath = await viewerProof(page, browser);
  await expectShareClipboard(electron, page);
  await captureOpener(electron);
  await follow(page, appOrigin + projectPath + "?viewport=mobile");
  await page.waitForURL(DESKTOP_ORIGIN + projectPath + "?viewport=mobile");
  await expect(page.getByTestId("viewer-share")).toBeVisible();
  await screenshot(page, "share-address");
  await follow(page, appOrigin + "/docs/publish");
  await follow(page, "https://example.com/review", true);
  await follow(page, "https://github.com/login");
  await follow(page, "https://checkout.stripe.com/desktop-test");
  await expect
    .poll(() => opened(electron))
    .toEqual([
      appOrigin + "/docs/publish",
      "https://example.com/review",
      "https://github.com/login",
      "https://checkout.stripe.com/desktop-test",
    ]);
  expect(await electron.windows()).toHaveLength(1);

  await seedFlow(page, flowKeys.signIn);
  let providerExchanged = false;
  let hostedRequests = 0;
  await page.route(appOrigin + "/auth/github/callback**", (route) => {
    hostedRequests++;
    return route.abort();
  });
  await page.route(apiOrigin + "/v1/auth/github/callback", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      code: "provider-code",
      state: githubState,
      codeVerifier,
    });
    expect(new URL(page.url()).search).toBe("");
    providerExchanged = true;
    return route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: {
          code: "unavailable",
          reason: "operation-unavailable",
          message: "Unavailable",
          request_id: "desktop-provider",
        },
      }),
    });
  });
  await follow(
    page,
    `${appOrigin}/auth/github/callback?code=provider-code&state=${githubState}`,
  );
  await expect(
    page.getByRole("heading", { name: "GitHub sign-in opens soon" }),
  ).toBeVisible();
  expect(providerExchanged).toBe(true);
  expect(hostedRequests).toBe(0);
  expect(page.url()).toBe(DESKTOP_ORIGIN + "/auth/github/callback");
  expect(await storedFlow(page, flowKeys.signIn)).toBeNull();
  await expectSafeNavigationDiagnostic(electron);

  const access = await page.evaluate(() =>
    window.moklyDesktopAuth?.accessToken(),
  );
  if (!access?.ok || !access.value)
    throw new Error("Missing bearer before sign-out");
  await page.goto(DESKTOP_ORIGIN + "/settings/account");
  await page.getByTestId("sign-out").click();
  await expect(
    page.getByRole("button", { name: "Continue in browser" }),
  ).toBeVisible();
  expect((await resumedCalls()).at(-1)).toEqual({
    path: "/v1/oauth/revoke",
    status: 200,
    origin: DESKTOP_ORIGIN,
  });
  await expect(readFile(refreshPath)).rejects.toMatchObject({ code: "ENOENT" });
  const after = await page.request.get(apiOrigin + "/v1/session", {
    headers: { Authorization: "Bearer " + access.value },
  });
  expect(after.status()).toBe(401);
});
