import "../dom";

import assert from "node:assert/strict";
import test from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";

import { defaultSelection } from "../../viewer/host";

import { localServe, setPageAddress } from "./local-serve-fixture";
import { registerViewerModules } from "./viewer-modules";

test("the local viewer reads Serve without credentials and addresses the frame at the Serve origin", async (t) => {
  setPageAddress(t, "https://app.example.test/local/0123456789abcdef");
  const origin = "http://127.0.0.1:43127";
  const requests = localServe(t, new Map([[origin, 11]]));
  // Stand in for the document frame. The actual cross-origin adapter sends the messages.
  t.mock.getter(HTMLIFrameElement.prototype, "contentWindow", () => window);
  t.mock.method(window.location, "replace", () => undefined);
  const post = t.mock.method(
    window,
    "postMessage",
    (_message: unknown, _target: string) => undefined,
  );
  const modules = registerViewerModules();
  t.after(() => modules.deregister());
  const { ViewerHost } = await import("../../viewer/published.web");
  const view = render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ViewerHost, {
        catalogue: {
          kind: "local",
          origin,
          onError: (error) => assert.fail(error.message),
        },
        selection: {
          ...defaultSelection,
          screen: "guide",
          viewport: "desktop",
        },
        status: "ready",
        theme: "light",
      }),
    }),
  );
  await act(async () => undefined);

  assert.deepEqual(requests[0], {
    url: "http://127.0.0.1:43127/mokly-viewer/index.json",
    credentials: "omit",
  });
  assert.deepEqual(requests.map(({ url }) => url).sort(), [
    "http://127.0.0.1:43127/mokly-viewer/entries/guide.json",
    "http://127.0.0.1:43127/mokly-viewer/events",
    "http://127.0.0.1:43127/mokly-viewer/index.json",
    "http://127.0.0.1:43127/mokly-viewer/live.json",
  ]);
  assert.deepEqual(
    [...new Set(requests.map(({ credentials }) => credentials))],
    ["omit"],
  );
  const frame = view.container.querySelector("iframe");
  assert.ok(frame, "the viewer mounted the document frame");
  await act(async () => fireEvent.load(frame));
  assert.deepEqual(
    [...new Set(post.mock.calls.map(({ arguments: [, target] }) => target))],
    ["http://127.0.0.1:43127"],
  );
  view.unmount();
});
