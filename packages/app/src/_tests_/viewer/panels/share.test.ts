import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { ToastProvider } from "@firna/ui/toast";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { render, within } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../../api/client";
import type { paths } from "../../../api/generated/schema";
import type { ApiReason } from "../../../api/reasons";
import { appOrigin } from "../../../config";
import type { ViewerSelection } from "../../../viewer/host";
import { apiFailure } from "../../api-responses";

/**
 * What Share draws and what it asks the API when its screen list fails,
 * mounted in a DOM. The panel reads through the real `useResource` and
 * `listScreens`, and composes the link itself. The API client's middleware
 * records each request and answers the screen list's failure for one reason,
 * as the API would. The reader arrived on a screen, and the panel reads the
 * list only for a publication with a comparison.
 *
 * Expo Router resolves to the press doubles, because `Action` reads its router
 * and Expo Router cannot load outside its runtime. The hook belongs to this
 * file's own test process.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    return specifier === "expo-router"
      ? { url: pressDoubles, shortCircuit: true }
      : next(specifier, context);
  },
});

/** The one operation the panel reads. */
const screens =
  "/v1/projects/{projectId}/publications/{publicationId}/screens" satisfies keyof paths;

/** One request that the panel sent: its operation and its query string. */
interface Sent {
  operation: string;
  query: string;
}

/** The first page of the screen list. */
const screenList: Sent = { operation: screens, query: "" };

/** The address the link names: the branch at the publication's commit. */
const target =
  "/acme/website/branches?branch=topic&commit=76d15b689ce73bad1e39aa6323368134c7785b1e";

/**
 * The failures of the screen list that keep the Screen group with Try again:
 * two 503s with a reason other than `operation-unavailable`, and the 500 that
 * the API sends for a missing or corrupt stored index, on each retry too.
 */
const failures = [
  "unavailable",
  "migrations-pending",
  "internal-error",
] as const satisfies readonly ApiReason[];

/** The link of the whole catalogue, which names no screen. */
const link = new URL(target, appOrigin).href;

const selection: ViewerSelection = {
  view: "all",
  screen: "start",
  viewport: "both",
  scheme: "light",
  search: "",
  tags: [],
};

/** One JSON answer of the API. */
function json(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Record each request in `sent`, in order. Fail the screen list with the
 * answer the API sends for `list`. Refuse any other request, so no read
 * reaches the network. The record keeps a refused request too.
 */
function answering(sent: Sent[], list?: ApiReason): Middleware {
  return {
    onRequest({ request, schemaPath }) {
      sent.push({ operation: schemaPath, query: new URL(request.url).search });
      if (schemaPath === screens && list !== undefined) {
        const { status, body } = apiFailure(list);
        return json(body, status);
      }
      throw new Error(`[app/tests] Share sent an unanswered ${schemaPath}`);
    },
  };
}

/**
 * The panel's markup, with each React `useId` value named by the order in
 * which it first appears. React numbers those values from one counter for the
 * whole process, so the same panel mounted twice differs there and nowhere
 * else.
 */
function markup(container: HTMLElement): string {
  const names = new Map<string, string>();
  return container.innerHTML.replace(/_r_[0-9a-v]+_/g, (id) => {
    const name = names.get(id) ?? `id-${names.size + 1}`;
    names.set(id, name);
    return name;
  });
}

/**
 * Mount the panel, with or without a comparison, and wait until its reads
 * settle. The selection names a screen, so with a comparison the panel
 * composes the link only after the screen list settles. The link in its field
 * therefore shows that every read settled, and the record holds each request
 * that the panel sent.
 */
async function panel(comparable: boolean, list?: ApiReason) {
  const { SharePanel } = await import("../../../viewer/panels/share");
  const sent: Sent[] = [];
  const middleware = answering(sent, list);
  api.use(middleware);
  try {
    const { container } = render(
      createElement(SharedUiThemeProvider, {
        theme: paletteUiTheme("light"),
        children: createElement(ToastProvider, {
          children: createElement(SharePanel, {
            projectId: "project",
            publicationId: "publication",
            target,
            live: false,
            visibility: "private",
            selection,
            defaults: { scheme: "light", publication: true },
            comparable,
            onSelectScreen: () => undefined,
          }),
        }),
      }),
    );
    const drawn = within(container);
    await drawn.findByDisplayValue(link, {}, { timeout: 10_000 });
    return {
      html: markup(container),
      labels: drawn.getAllByRole("button").map((button) => button.textContent),
      requests: sent,
    };
  } finally {
    api.eject(middleware);
  }
}

test("Share hides its Screen group for an operation-unavailable list, offers Try again for any other failure, and links the reference at its commit", async () => {
  // The API cannot list the screens of a catalogue that an earlier Mokly
  // release wrote. Share then draws what it draws for a publication with
  // nothing to compare: the link and Copy link, and no Screen group.
  const unlisted = await panel(true, "operation-unavailable");
  assert.deepEqual(unlisted.labels, ["Copy link"]);
  assert.doesNotMatch(unlisted.html, />Screen</);
  const plain = await panel(false);
  assert.equal(unlisted.html, plain.html);

  // Share reads the screen list only for a publication with a comparison, and
  // asks the API for no link. For both, the link names no screen, also not
  // the screen the reader arrived on.
  assert.deepEqual(plain.requests, []);
  assert.deepEqual(unlisted.requests, [screenList]);

  // Any other failure keeps the failed list in the Screen group, with Try
  // again, also a 503 with another reason and a 500. The link names no screen.
  for (const reason of failures) {
    const failed = await panel(true, reason);
    assert.deepEqual(failed.labels, ["Copy link", "Try again"], reason);
    assert.match(failed.html, />Screen</, reason);
    assert.match(failed.html, /Screens couldn’t load/, reason);
    assert.deepEqual(failed.requests, [screenList], reason);
  }
});
