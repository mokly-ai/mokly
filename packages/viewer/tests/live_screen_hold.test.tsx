/**
 * The hold of a live frame in a shell that follows Serve: a frame that runs
 * live loads nothing until the shell knows where live frames mount. The hold
 * ends when the descriptor installs, which opens the frame on the live port,
 * or at the first failed load, which opens its static document. A frame
 * without the live marker, and every frame of a page on another host name,
 * never holds.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup } from "@testing-library/react";

import { liveDescriptor } from "./data_fakes.js";
import { unregisterDom } from "./dom_teardown.js";
import {
  HOME_URL,
  homeDetail,
  LIVE_GENERATION,
  publication,
} from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

const LIVE_SANDBOX = "allow-same-origin allow-scripts allow-forms";

/** Open the shell document on Serve's loopback address. */
function registerLoopbackDocument(t: TestContext): void {
  GlobalRegistrator.register({
    url: new URL(HOME_URL, "http://127.0.0.1:4100").href,
    settings: {
      enableIframePageLoading: true,
      fetch: {
        interceptor: {
          beforeAsyncRequest: async ({ window }) =>
            new window.Response("<!doctype html><title>Preview</title>", {
              headers: { "content-type": "text/html" },
            }),
        },
      },
    },
  });
  t.after(async () => {
    cleanup();
    await unregisterDom();
  });
}

/**
 * The address and sandbox of each frame of Home, by viewport. Its mobile
 * view carries the live marker, and its desktop view does not.
 */
function frames(container: HTMLElement): Record<string, string> {
  return Object.fromEntries(
    [
      ...container.querySelectorAll<HTMLIFrameElement>(
        "iframe[data-workspace-frame]",
      ),
    ].map((frame) => [
      frame.dataset["workspaceFrame"] ?? "",
      `${new URL(frame.src).origin} ${frame.getAttribute("sandbox")}`,
    ]),
  );
}

test("a live frame waits for the descriptor and then opens on the live port, while a frame without the marker loads at once", async (t) => {
  registerLoopbackDocument(t);
  const shell = await renderPublicationShell(publication(0), [homeDetail(0)]);
  assert.deepEqual(frames(shell.view.container), {
    desktop: "https://catalogue.test allow-same-origin",
  });

  await act(async () =>
    shell.source.live!.descriptor().resolve({
      ...liveDescriptor(LIVE_GENERATION),
      livePort: 4101,
    }),
  );
  assert.deepEqual(frames(shell.view.container), {
    desktop: "https://catalogue.test allow-same-origin",
    mobile: `http://127.0.0.1:4101 ${LIVE_SANDBOX}`,
  });
});

test("a failed descriptor load ends the wait with the static document, and a later descriptor with a port opens the frame live", async (t) => {
  registerLoopbackDocument(t);
  // The shell warns once that live prop editing is unavailable.
  t.mock.method(console, "warn", () => undefined);
  const shell = await renderPublicationShell(publication(0), [homeDetail(0)]);
  await act(async () =>
    shell.source.live!.descriptor().reject(new Error("offline")),
  );
  assert.deepEqual(frames(shell.view.container), {
    desktop: "https://catalogue.test allow-same-origin",
    mobile: "https://catalogue.test allow-same-origin",
  });

  // The next publication loads the descriptor again.
  await shell.publish(publication(1), homeDetail(1));
  await act(async () =>
    shell.source.live!.descriptor().resolve({
      ...liveDescriptor(LIVE_GENERATION),
      livePort: 4101,
    }),
  );
  assert.equal(
    frames(shell.view.container)["mobile"],
    `http://127.0.0.1:4101 ${LIVE_SANDBOX}`,
  );
});

test("a page on another host name never waits and keeps live views static", async (t) => {
  registerShellDocument(t);
  const shell = await renderPublicationShell(publication(0), [homeDetail(0)]);
  assert.deepEqual(frames(shell.view.container), {
    desktop: "https://catalogue.test allow-same-origin",
    mobile: "https://catalogue.test allow-same-origin",
  });
  await act(async () =>
    shell.source.live!.descriptor().resolve({
      ...liveDescriptor(LIVE_GENERATION),
      livePort: 4101,
    }),
  );
  assert.equal(
    frames(shell.view.container)["mobile"],
    "https://catalogue.test allow-same-origin",
  );
});
