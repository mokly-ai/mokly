/** The private Serve routes: the live descriptor, the event stream and renders. */

import { VIEWER_DIRECTORY } from "@mokly/model";

import { EVENTS_PATH, LIVE_PATH } from "../catalogue/delivery_paths.js";
import { readLiveDescriptor } from "../catalogue/live_reader.js";
import { fetchJson, type JsonFetch } from "../catalogue/sources.js";
import type { ViewerCredentials } from "../host/types.js";
import type { ShellLiveSource } from "../shell/data_source.js";

import type { StandaloneWindow } from "./data_source.js";
import { subscribeServeEvents } from "./live_events.js";
import {
  failureMessage,
  readRenderResponse,
  renderFailure,
  renderRequestBody,
} from "./live_render.js";

/** Serve's live routes on the stub's own origin. */
export function standaloneLiveSource(win: StandaloneWindow): ShellLiveSource {
  return serveLiveTransport(
    new URL("/", win.location.href),
    "same-origin",
    win,
  );
}

/** Read Serve's live routes on the standalone or embedded artifact origin. */
export function serveLiveTransport(
  root: URL,
  credentials: ViewerCredentials | "same-origin",
  browser: Pick<StandaloneWindow, "fetch" | "EventSource">,
): ShellLiveSource {
  const embedded = credentials !== "same-origin";
  const fixedRoute = embedded ? { redirect: "error" as const } : {};
  const fetch: JsonFetch = (url, init) =>
    browser.fetch(url, { ...init, credentials });
  return {
    async loadDescriptor(signal) {
      const { value } = await fetchJson(
        new URL(LIVE_PATH, root),
        signal,
        fetch,
      );
      return readLiveDescriptor(value);
    },
    subscribe(listener) {
      const url = new URL(EVENTS_PATH, root);
      return subscribeServeEvents(
        () => {
          if (!browser.EventSource)
            throw new Error("EventSource is unavailable.");
          return embedded
            ? new browser.EventSource(url, {
                withCredentials: credentials === "include",
              })
            : new browser.EventSource(url);
        },
        listener,
        embedded ? root.origin : undefined,
      );
    },
    async render(descriptor, request, signal) {
      const response = await fetch(
        new URL(`${VIEWER_DIRECTORY}/components/render`, root),
        {
          method: "POST",
          ...fixedRoute,
          signal,
          headers: {
            "content-type": "application/json",
            "x-mokly-render-token": descriptor.render.token,
          },
          body: renderRequestBody(request),
        },
      );
      if (!response.ok)
        throw renderFailure(response.status, await failureMessage(response));
      return readRenderResponse(await response.json(), request);
    },
    async previewExpired(previewUrl, signal) {
      const url = new URL(previewUrl, root);
      if (embedded && url.origin !== root.origin) return false;
      const response = await fetch(url, {
        method: "HEAD",
        cache: "no-store",
        ...fixedRoute,
        signal,
      });
      return response.status === 410;
    },
  };
}
