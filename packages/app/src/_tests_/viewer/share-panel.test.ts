import assert from "node:assert/strict";
import { test } from "node:test";

import { ToastProvider } from "@firna/ui/toast";
import { createElement } from "react";

import { ApiError } from "../../api/errors";
import type { ShareLink } from "../../api/types";
import type { ViewerSelection } from "../../viewer/host";
import { tabAt } from "../page-window";
import { answers, failures } from "../resource-doubles";
import { draw, recordingPage } from "../server-render";

/**
 * What Share draws when its screen list fails, rendered in Node with the link
 * read answered. The reader arrived on a screen, and the panel reads the list
 * only for a publication with a comparison.
 */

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

/** One failed answer of the screen list: HTTP 503 with one reason. */
function unavailable(reason: string): ApiError {
  return new ApiError({
    code: "unavailable",
    reason,
    message: "The screens could not be listed.",
    requestId: "01994f10-0000-7000-8000-0000000000dd",
    status: 503,
  });
}

/** Draw the panel, with or without a comparison, over the screen list read. */
async function panel(comparable: boolean, list?: ApiError) {
  const { SharePanel } = await import("../../viewer/panels/share");
  answers.set("viewer-share:", link);
  if (list !== undefined) failures.set("viewer-screens:", list);
  try {
    const { html, buttons } = draw(
      recordingPage(tabAt()).page,
      createElement(ToastProvider, {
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
    );
    return { html, labels: buttons.map((button) => button.label) };
  } finally {
    answers.delete("viewer-share:");
    failures.delete("viewer-screens:");
  }
}

test("Share hides its Screen group for an operation-unavailable list and offers Try again for any other failure", async () => {
  // The API cannot list the screens of a catalogue that an earlier Mokly
  // release wrote. Share then draws what it draws for a publication with
  // nothing to compare: the link and Copy link, and no Screen group.
  const unlisted = await panel(true, unavailable("operation-unavailable"));
  assert.deepEqual(unlisted.labels, ["Copy link"]);
  assert.doesNotMatch(unlisted.html, />Screen</);
  assert.equal(unlisted.html, (await panel(false)).html);

  // Any other failure keeps the failed list in the Screen group, with Try
  // again, also a 503 with another reason.
  for (const reason of ["unavailable", "migrations-pending"]) {
    const failed = await panel(true, unavailable(reason));
    assert.deepEqual(failed.labels, ["Copy link", "Try again"], reason);
    assert.match(failed.html, />Screen</, reason);
    assert.ok(failed.html.includes("Screens couldn’t load"), reason);
  }
});
