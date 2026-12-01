import { request as network } from "@playwright/test";
import type { BrowserContext, Request, Response } from "@playwright/test";

import { expect, open, test } from "../harness";

import { catalogueCookie } from "./access-cookie";
import {
  embeddedAccessFixture,
  screenImageAlt,
  screenImagePath,
  startDocumentPath,
} from "./embedded-access-fixture";
import { canvasFrame, publishedProject } from "./support";

const accessWorkerPath = "/mokly-viewer/client/access-worker.js";

async function hasCatalogueCookie(context: BrowserContext, origin: string) {
  return (await context.cookies(origin)).some(
    ({ name }) => name === catalogueCookie,
  );
}

async function dropExchangeCookie(context: BrowserContext, url: string) {
  await context.route(url, async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.continue();

    // Strip Set-Cookie at the network so the browser can still run service workers.
    // A separate request context keeps the server's cookie out of the browser jar.
    const exchange = await network.newContext();
    try {
      const response = await exchange.fetch(request, { maxRedirects: 0 });
      const headers = response.headers();
      delete headers["set-cookie"];
      await route.fulfill({ response, headers });
    } finally {
      await exchange.dispose();
    }
  });
}

async function readExchange(response: Response) {
  const observedSecond = Math.floor(Date.now() / 1_000);
  expect(response.status(), "catalogue access exchange status").toBe(200);
  const body: unknown = await response.json();
  if (
    typeof body !== "object" ||
    body === null ||
    !("token" in body) ||
    typeof body.token !== "string" ||
    body.token.length === 0 ||
    !("expiresIn" in body) ||
    typeof body.expiresIn !== "number" ||
    !Number.isSafeInteger(body.expiresIn) ||
    body.expiresIn <= 0
  )
    throw new Error("Expected a token and a lifetime from /_access");
  return { token: body.token, expiresIn: body.expiresIn, observedSecond };
}

test("a private screen opens without the cookie and its worker uses the renewed bearer", async ({
  context,
  page,
}, testInfo) => {
  await page.clock.install();
  const { catalogueUrl, publicationPath } = await publishedProject(
    page,
    "embedded-access",
    {
      branch: "main",
      currentOnly: true,
      fixture: embeddedAccessFixture(testInfo.outputPath("publication.tar.gz")),
    },
  );
  if (catalogueUrl === null) throw new Error("Expected a publication URL");
  const { origin } = new URL(catalogueUrl);
  const exchangeUrl = origin + "/_access";
  const workerUrl = origin + accessWorkerPath;
  await dropExchangeCookie(context, exchangeUrl);

  const workerRequests = new Map<string, Request>();
  context.on("request", (request) => {
    if (request.serviceWorker()?.url() === workerUrl)
      workerRequests.set(request.url(), request);
  });
  const isExchange = (response: Response) =>
    response.url() === exchangeUrl && response.request().method() === "POST";
  const isStartDocument = (response: Response) => {
    const url = new URL(response.url());
    return (
      url.origin === origin &&
      url.pathname === startDocumentPath &&
      response.request().isNavigationRequest()
    );
  };

  const [first, startPage, document] = await Promise.all([
    page.waitForResponse(isExchange).then(readExchange),
    page.waitForResponse(
      (response) => isStartDocument(response) && !response.fromServiceWorker(),
    ),
    page.waitForResponse(
      (response) => isStartDocument(response) && response.fromServiceWorker(),
    ),
    open(page, `${publicationPath}?catalogueScreen=start&viewport=desktop`),
  ]);
  expect(
    startPage.status(),
    "the unauthenticated frame gets the start page",
  ).toBe(401);
  expect(
    document.status(),
    "the access worker serves the screen document",
  ).toBe(200);
  const documentFetch = workerRequests.get(document.url());
  expect(
    (await documentFetch?.headerValue("authorization")) ===
      `Bearer ${first.token}`,
    "the access worker sends the first exchange's bearer for the screen document",
  ).toBe(true);
  expect(
    await hasCatalogueCookie(context, origin),
    "no catalogue cookie was stored",
  ).toBe(false);

  const frame = canvasFrame(page, "Start — desktop");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  const screen = frame.contentFrame();
  const image = screen.getByRole("img", { name: screenImageAlt, exact: true });
  await expect(image).toBeVisible();
  await expect(image).toHaveJSProperty("complete", true);
  expect(
    await image.evaluate((element) =>
      element instanceof HTMLImageElement ? element.naturalWidth : 0,
    ),
  ).toBeGreaterThan(0);
  await expect(
    screen.getByText("Ready to publish: Start", { exact: true }),
  ).toHaveCSS("color", "rgb(15, 118, 110)");

  // The local server signs in whole seconds. A new signing second allows a distinct token.
  await expect
    .poll(() => Math.floor(Date.now() / 1_000), {
      message: "the catalogue signer can issue a token with a new expiry",
    })
    .toBeGreaterThan(first.observedSecond);
  const [renewed] = await Promise.all([
    page.waitForResponse(isExchange).then(readExchange),
    page.clock.fastForward(first.expiresIn * 1_000 + 1),
  ]);
  expect(
    renewed.token === first.token,
    "the renewal minted a distinct token",
  ).toBe(false);

  // The server still accepts the first token on its real clock. The bearer proves renewal.
  // Read from the same frame to leave its existing worker and handshake in place.
  const probeUrl = origin + screenImagePath + "?renewal-proof";
  await expect
    .poll(
      async () => {
        workerRequests.delete(probeUrl);
        const status = await image.evaluate(async (_, url) => {
          const answer = await fetch(url, { cache: "no-store" });
          await answer.arrayBuffer();
          return answer.status;
        }, probeUrl);
        const bearer = await workerRequests
          .get(probeUrl)
          ?.headerValue("authorization");
        if (bearer === `Bearer ${first.token}`)
          return `initial bearer (HTTP ${status})`;
        if (bearer === `Bearer ${renewed.token}`)
          return `renewed bearer (HTTP ${status})`;
        return `no matching worker bearer (HTTP ${status})`;
      },
      {
        message:
          "the access worker must send the renewed bearer on a new request from the mounted frame",
      },
    )
    .toBe("renewed bearer (HTTP 200)");
  expect(
    await hasCatalogueCookie(context, origin),
    "renewal stored no catalogue cookie",
  ).toBe(false);
});
