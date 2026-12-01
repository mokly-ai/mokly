import type { Page } from "@playwright/test";

import { appOrigin } from "../origins";

/** Change the outcome of one catalogue GET while leaving the exchange real. */
export async function routeAccessStatus(
  page: Page,
  origin: string,
  path: string,
  status: number | "abort",
  withBearer: boolean,
) {
  await page.route(
    (url) => url.origin === origin && url.pathname === path,
    async (route) => {
      const request = route.request();
      if (request.method() !== "GET") return route.fallback();
      const authorization = await request.headerValue("authorization");
      if ((authorization !== null) !== withBearer) return route.fallback();
      if (status === "abort") return route.abort();
      return route.fulfill({
        status,
        headers: {
          "access-control-allow-origin": appOrigin,
          "access-control-allow-credentials": "true",
        },
        body: "",
      });
    },
  );
}

const unavailableFrame = (controlled: boolean) => `<!doctype html>
<script>
  const host = new URL(location.href).searchParams.get("mokly-host");
  const channel = "mokly-frame-access";
  const send = (message) => parent.postMessage(JSON.stringify({ channel, version: 1, ...message }), host);
  window.addEventListener("message", async (event) => {
    if (event.source !== parent || event.origin !== host || typeof event.data !== "string") return;
    const message = JSON.parse(event.data);
    if (message.channel === channel && message.version === 1 && message.type === "token" &&
        typeof message.token === "string" && message.token.length > 0 &&
        Number.isSafeInteger(message.expiresAt)) {
      await window.recordFrameAccessToken(message.token);
      send({ type: "unavailable" });
    }
  });
  send({ type: "request", controlled: ${controlled} });
</script>`;

/** A catalogue-origin document that can get a token but cannot use it to open. */
export async function routeUnavailableFrame(
  page: Page,
  origin: string,
  controlled: boolean,
) {
  const received: string[] = [];
  await page.exposeFunction("recordFrameAccessToken", (token: string) => {
    received.push(token);
  });
  await page.route(
    (url) =>
      url.origin === origin &&
      url.pathname.startsWith("/static/mokly-generated/") &&
      url.searchParams.get("mokly-host") === appOrigin,
    (route) =>
      route.fulfill({
        contentType: "text/html",
        body: unavailableFrame(controlled),
      }),
  );
  return received;
}
