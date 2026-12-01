import type { Page, Request } from "@playwright/test";

import { accessStartPath } from "../../viewer/access-exchange";
import { expect, open, test } from "../harness";

import {
  routeAccessStatus,
  routeUnavailableFrame,
} from "./access-browser-fixture";
import { catalogueCookie, checkCookieAccess } from "./access-cookie";
import { canvasFrame, publishedProject } from "./support";

const shell = "[data-mokly-shell]";
const startPage = `/${accessStartPath}`;
const index = "/mokly-viewer/index.json";
const exchangePath = "/_access";
const renewedFrameToken = "renewed-frame-token";
const blockedTitle = "This publication can’t open in this browser";

function originOf(catalogueUrl: string | null): string {
  if (catalogueUrl === null)
    throw new Error("The publication has no catalogue origin.");
  return new URL(catalogueUrl).origin;
}

/** The blocked stage is one final message: its title, its line, no action. */
async function expectBlockedStage(page: Page): Promise<void> {
  const card = page.getByRole("alert").filter({
    has: page.getByRole("heading", { name: blockedTitle, exact: true }),
  });
  await expect(card).toBeVisible();
  await expect(
    card.getByText("Open it in Chrome, Edge or Firefox on a computer.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(card.getByRole("button")).toHaveCount(0);
  await expect(card.getByRole("link")).toHaveCount(0);
  await expect(page.getByTestId("open-catalogue-tab")).toHaveCount(0);
}

test(
  "a private publication is opened with the publication host's own cookie, renewed once, and confirmed before a switch loads",
  checkCookieAccess,
);

test("a refused private catalogue leaves a retry or a covered comparison", async ({
  page,
}) => {
  const made = await publishedProject(page, "refused-grant");
  const origin = originOf(made.catalogueUrl);

  await test.step("an expired credential leaves a retry rather than a blank stage", async () => {
    await page.route("**/_access", (route) =>
      route.fulfill({ status: 401, body: "" }),
    );
    await open(page, made.publicationPath);
    await expect(
      page.getByText("This publication couldn’t open"),
    ).toBeVisible();
    await expect(page.getByTestId("access-retry")).toBeVisible();
    await page.unrouteAll({ behavior: "wait" });
  });

  await test.step("a private comparison read sends no credentials and covers the stage", async () => {
    const comparisonResponse = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.origin === origin && url.pathname.startsWith("/mokly-viewer/diffs/")
      );
    });

    await open(page, made.publicationPath + "?catalogueScreen=start");
    await expect(
      page.getByRole("heading", { level: 2, name: "Start" }),
    ).toBeVisible();
    // The compare modes stand in the Changes tab of the right panel.
    await page.getByRole("tab", { name: "Changes", exact: true }).click();
    await page
      .getByRole("button", { name: "Side by side", exact: true })
      .click();
    // The viewer reads comparison documents itself without the catalogue cookie.
    const embedded = await comparisonResponse;
    const embeddedHeaders = await embedded.request().allHeaders();
    const embeddedCookieNames = (embeddedHeaders.cookie ?? "")
      .split(";")
      .map((part) => part.trim().split("=", 1)[0])
      .filter(Boolean);
    expect(embedded.status()).toBe(401);
    expect(embeddedCookieNames).not.toContain(catalogueCookie);
    expect(embeddedCookieNames).not.toContain("mkc_session");
    // The overlay draws its own card, announced as an alert: the limit and the
    // reader's way back.
    const overlay = page.locator('[data-mokly-slot="stageOverlay"]');
    await expect(overlay).toBeVisible();
    const card = overlay.getByRole("alert").filter({
      has: page.getByRole("heading", {
        name: "Comparisons aren’t available for private publications",
        exact: true,
      }),
    });
    await expect(card).toBeVisible();
    await expect(
      card.getByText("Choose another screen to keep browsing.", {
        exact: true,
      }),
    ).toBeVisible();
    // The overlay offers no action, also beside its card.
    await expect(overlay.getByRole("button")).toHaveCount(0);
    await expect(overlay.getByRole("link")).toHaveCount(0);

    await page
      .getByRole("navigation", { name: "Catalogue" })
      .getByRole("link", { name: "Finish", exact: true })
      .click();
    await expect(card).toBeHidden();
    await expect(overlay).toBeHidden();
    await expect(
      canvasFrame(page, "Finish — desktop")
        .contentFrame()
        .getByRole("heading", {
          level: 1,
          name: "Publication details",
          exact: true,
        }),
    ).toBeVisible();
  });
});

test("a failed cookie confirmation opens the private catalogue with bearer reads", async ({
  page,
}) => {
  const made = await publishedProject(page, "bearer-access");
  const origin = originOf(made.catalogueUrl);
  await routeAccessStatus(page, origin, "/", 401, false);
  const detail = "/mokly-viewer/entries/start.json";
  const requests: Request[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.origin === origin &&
      request.method() === "GET" &&
      ["/", startPage, index, detail].includes(url.pathname)
    ) {
      requests.push(request);
    }
  });

  await open(page, made.publicationPath);
  await expect(page.locator(shell)).toBeVisible();
  await page.getByRole("link", { name: /^Start( Changed)?$/ }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Start" }),
  ).toBeVisible();

  expect(requests.map((request) => new URL(request.url()).pathname)).toEqual([
    "/",
    startPage,
    "/",
    index,
    detail,
  ]);
  const [cookie, check, ...reads] = await Promise.all(
    requests.map((request) => request.allHeaders()),
  );
  expect(cookie?.authorization).toBeUndefined();
  expect(check?.authorization).toMatch(/^Bearer /);
  for (const headers of [check, ...reads]) {
    expect(headers?.authorization).toBe(check?.authorization);
    expect(headers?.cookie).toBeUndefined();
  }
});

test("a missing start page shows the blocked stage before the viewer mounts", async ({
  page,
}) => {
  const made = await publishedProject(page, "missing-access-start");
  const origin = originOf(made.catalogueUrl);
  await routeAccessStatus(page, origin, "/", 401, false);
  await routeAccessStatus(page, origin, startPage, 404, true);

  await open(page, made.publicationPath);
  await expectBlockedStage(page);
  await expect(page.locator(shell)).toHaveCount(0);
});

test("a failed bearer confirmation offers Try again", async ({ page }) => {
  const made = await publishedProject(page, "refused-bearer");
  const origin = originOf(made.catalogueUrl);
  await routeAccessStatus(page, origin, "/", 401, false);
  await routeAccessStatus(page, origin, "/", 401, true);

  await open(page, made.publicationPath);
  await expect(page.getByText("This publication couldn’t open")).toBeVisible();
  const retry = page.getByTestId("access-retry");
  await expect(retry).toBeVisible();
  await expect(page.locator(shell)).toHaveCount(0);
  await page.unrouteAll({ behavior: "wait" });
  await retry.click();
  await expect(page.locator(shell)).toBeVisible();
});

async function openUnavailableFrame(page: Page, controlled: boolean) {
  const made = await publishedProject(page, "unavailable-frame-access");
  const origin = originOf(made.catalogueUrl);
  await routeAccessStatus(page, origin, "/", "abort", false);
  const frameTokens = await routeUnavailableFrame(page, origin, controlled);
  let exchanges = 0;
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.origin === origin &&
      url.pathname === exchangePath &&
      request.method() === "POST"
    )
      exchanges += 1;
  });
  const indexRead = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      url.origin === origin &&
      url.pathname === index &&
      request.method() === "GET"
    );
  });

  const path = controlled
    ? `${made.publicationPath}?viewport=desktop`
    : made.publicationPath;
  await open(page, path);
  await expect(page.locator(shell)).toBeVisible();
  const authorization = await (await indexRead).headerValue("authorization");
  expect(authorization).toMatch(/^Bearer /);
  if (controlled) {
    // The server can issue the same token twice in one second. Keep the POST
    // real and give its successful reply a distinct token for the test frame.
    await page.route(new URL(exchangePath, origin).href, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      const response = await route.fetch();
      if (!response.ok()) return route.fulfill({ response });

      const body: unknown = await response.json();
      if (
        typeof body !== "object" ||
        body === null ||
        !("token" in body) ||
        typeof body.token !== "string"
      )
        return route.fulfill({ response });
      return route.fulfill({
        response,
        json: { ...body, token: renewedFrameToken },
      });
    });
  }
  await page.getByRole("link", { name: /^Start( Changed)?$/ }).click();
  await expectBlockedStage(page);
  await expect(page.locator(shell)).toHaveCount(0);
  expect(frameTokens.length).toBeGreaterThan(0);
  return {
    authorization,
    frameTokens,
    get exchanges() {
      return exchanges;
    },
  };
}

test("a private frame that cannot open with its token replaces the viewer with the blocked stage", async ({
  page,
}) => {
  const { authorization, exchanges, frameTokens } = await openUnavailableFrame(
    page,
    false,
  );
  for (const token of frameTokens)
    expect(`Bearer ${token}`).toBe(authorization);
  expect(exchanges).toBe(1);
});

test("a private frame with a failed worker gets a new token", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date());
  const { authorization, exchanges, frameTokens } = await openUnavailableFrame(
    page,
    true,
  );
  expect(exchanges).toBe(2);
  for (const token of frameTokens) {
    expect(`Bearer ${token}`).not.toBe(authorization);
    expect(token).toBe(renewedFrameToken);
  }
});
