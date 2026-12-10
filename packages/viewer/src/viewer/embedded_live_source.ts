import { VIEWER_DIRECTORY } from "@mokly/model";

import {
  mimeEssence,
  readCatalogueResponse,
  sameResponseUrl,
  type CatalogueReadEnvironment,
} from "../catalogue/catalogue_response.js";
import { LIVE_PATH } from "../catalogue/delivery_paths.js";
import { readLiveDescriptor } from "../catalogue/live_reader.js";
import { DeliveryFetchError } from "../catalogue/sources.js";
import type { ShellLiveSource } from "../shell/data_source.js";
import {
  failureMessage,
  readRenderResponse,
  renderFailure,
  renderRequestBody,
} from "../standalone/live_render.js";

import { subscribeLiveEvents } from "./embedded_live_events.js";
import { readLiveJson } from "./embedded_live_reads.js";

/** Read Serve's private routes from an embedded live viewer. */
export function embeddedLiveSource(
  environment: CatalogueReadEnvironment,
): ShellLiveSource {
  return {
    async loadDescriptor(signal) {
      const { value } = await readLiveJson(
        environment,
        "live",
        new URL(LIVE_PATH, environment.baseUrl),
        signal,
      );
      return readLiveDescriptor(value);
    },
    subscribe: (listener) => subscribeLiveEvents(environment, listener),
    async render(descriptor, request, signal) {
      const url = new URL(
        `${VIEWER_DIRECTORY}/components/render`,
        environment.baseUrl,
      );
      return readCatalogueResponse(
        environment,
        "render",
        url,
        {
          method: "POST",
          redirect: "error",
          signal,
          headers: {
            "content-type": "application/json",
            "x-mokly-render-token": descriptor.render.token,
          },
          body: renderRequestBody(request),
        },
        async (response) => {
          if (!sameResponseUrl(response.url, url))
            throw new DeliveryFetchError();
          if (!response.ok)
            throw renderFailure(
              response.status,
              await failureMessage(response),
            );
          if (
            mimeEssence(response.headers.get("content-type")) !==
            "application/json"
          )
            throw new DeliveryFetchError();
          const value: unknown = await response.json();
          signal.throwIfAborted();
          return readRenderResponse(value, request);
        },
      );
    },
    async previewExpired(previewUrl, signal) {
      const url = new URL(previewUrl, environment.baseUrl);
      if (url.origin !== new URL(environment.baseUrl).origin) return false;
      return readCatalogueResponse(
        environment,
        "preview",
        url,
        { cache: "no-store", redirect: "error", signal },
        (response) =>
          sameResponseUrl(response.url, url) && response.status === 410,
      );
    },
  };
}
