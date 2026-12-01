import "../../dom";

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
import type { ShareLink } from "../../../api/types";
import type { ViewerSelection } from "../../../viewer/host";
import { apiFailure } from "../../api-responses";

/**
 * What Share draws when its screen list fails, mounted in a DOM. The panel
 * reads through the real `useResource`, `listScreens` and `getShareLink`, and
 * the API client's middleware answers each request as the API would: the link,
 * and the screen list's failure for one reason. The reader arrived on a
 * screen, and the panel reads the list only for a publication with a
 * comparison.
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

/** The two operations the panel reads. */
const operations = {
  screens: "/v1/projects/{projectId}/publications/{publicationId}/screens",
  share: "/v1/projects/{projectId}/publications/{publicationId}/share",
} as const satisfies Record<string, keyof paths>;

const link: ShareLink = {
  url: "https://app.example.test/acme/website/publication",
  access: "members",
};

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
 * Answer the link, and fail the screen list with the answer the API sends for
 * `list`. Any other request fails, so no read reaches the network.
 */
function answering(list?: ApiReason): Middleware {
  return {
    onRequest({ schemaPath }) {
      if (schemaPath === operations.share) return json(JSON.stringify(link));
      if (schemaPath === operations.screens && list !== undefined) {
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
 * settle. The selection names a screen, so with a comparison the panel asks
 * for the link only after the screen list settles. The link in its field
 * therefore shows that every read settled.
 */
async function panel(comparable: boolean, list?: ApiReason) {
  const { SharePanel } = await import("../../../viewer/panels/share");
  const middleware = answering(list);
  api.use(middleware);
  try {
    const { container } = render(
      createElement(SharedUiThemeProvider, {
        theme: paletteUiTheme("light"),
        children: createElement(ToastProvider, {
          children: createElement(SharePanel, {
            projectId: "project",
            publicationId: "publication",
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
    await drawn.findByDisplayValue(link.url, {}, { timeout: 10_000 });
    return {
      html: markup(container),
      labels: drawn.getAllByRole("button").map((button) => button.textContent),
    };
  } finally {
    api.eject(middleware);
  }
}

test("Share hides its Screen group for an operation-unavailable list and offers Try again for any other failure", async () => {
  // The API cannot list the screens of a catalogue that an earlier Mokly
  // release wrote. Share then draws what it draws for a publication with
  // nothing to compare: the link and Copy link, and no Screen group.
  const unlisted = await panel(true, "operation-unavailable");
  assert.deepEqual(unlisted.labels, ["Copy link"]);
  assert.doesNotMatch(unlisted.html, />Screen</);
  assert.equal(unlisted.html, (await panel(false)).html);

  // Any other failure keeps the failed list in the Screen group, with Try
  // again, also a 503 with another reason.
  for (const reason of ["unavailable", "migrations-pending"] as const) {
    const failed = await panel(true, reason);
    assert.deepEqual(failed.labels, ["Copy link", "Try again"], reason);
    assert.match(failed.html, />Screen</, reason);
    assert.match(failed.html, /Screens couldn’t load/, reason);
  }
});
