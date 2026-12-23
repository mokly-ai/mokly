import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import { serveLiveSource } from "../src/index.js";

import { flush } from "./data_fakes.js";
import {
  APP_ORIGIN,
  COMPONENT_PATH,
  editableEmbeddedServe,
  PREVIEW_PATH,
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import { renderEmbeddedServe } from "./embedded_serve_view.js";
import { showPropsSection } from "./props_section_on.js";

/** Record navigation and answer the probe messages of one frame. */
function attachPreviewProbe(frame: HTMLIFrameElement) {
  const win = frame.ownerDocument.defaultView;
  assert.ok(win);
  const navigations: string[] = [];
  const destinations: string[] = [];
  const child = {
    location: {
      replace: (url: string) => navigations.push(url),
    },
    postMessage(data: string, origin: string) {
      const request: unknown = JSON.parse(data);
      if (
        typeof request !== "object" ||
        request === null ||
        !("version" in request) ||
        request.version !== 5 ||
        !("type" in request) ||
        !("nonce" in request)
      )
        return;
      destinations.push(origin);
      const body =
        request.type === "hello"
          ? { type: "ready" }
          : "requestId" in request
            ? request.type === "measure-content"
              ? { type: "content-box", requestId: request.requestId, box: null }
              : { type: "ack", requestId: request.requestId }
            : undefined;
      if (!body) return;
      win.dispatchEvent(
        Object.assign(new win.Event("message"), {
          data: JSON.stringify({
            channel: "mokly-frame-probe",
            version: 5,
            nonce: request.nonce,
            ...body,
          }),
          origin: SERVE_ORIGIN,
          source: child,
          ports: [],
        }),
      );
    },
  };
  Object.defineProperty(frame, "contentWindow", { value: child });
  return { navigations, destinations };
}

test("a live embedded viewer mounts an edited frame through the Serve probe and checks expiry", async (t) => {
  showPropsSection(t);
  const serve = editableEmbeddedServe(2);
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: { screenPath: COMPONENT_PATH, viewport: "desktop" },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    transport: serve.transport,
    panelTab: "inspect",
    onPanelTabChange() {},
  });
  const frame = view.container.querySelector<HTMLIFrameElement>(
    `iframe[data-workspace-variant="${COMPONENT_PATH}"]`,
  );
  assert.ok(frame);
  const probe = attachPreviewProbe(frame);
  const field = within(view.container).getByRole("checkbox", {
    name: "Active",
  });
  await act(async () => {
    fireEvent.click(field);
    await flush();
  });
  const renderUrl = new URL(PREVIEW_PATH, SERVE_ORIGIN);
  renderUrl.searchParams.set("mokly-host", APP_ORIGIN);
  assert.deepEqual(probe.navigations, [renderUrl.href]);
  assert.equal(
    frame.getAttribute("sandbox"),
    "allow-same-origin allow-scripts",
  );
  await act(async () => {
    fireEvent.load(frame);
    await flush();
  });
  assert.equal(frame.dataset.moklyFrameState, "ready");
  assert.deepEqual([...new Set(probe.destinations)], [SERVE_ORIGIN]);
  assert.deepEqual(
    serve.requests
      .filter(({ url }) => url.pathname === PREVIEW_PATH)
      .map(({ url, method, credentials }) => [url.href, method, credentials]),
    [[new URL(PREVIEW_PATH, SERVE_ORIGIN).href, "GET", "include"]],
  );
});
