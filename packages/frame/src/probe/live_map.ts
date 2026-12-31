import { currentDocumentPath } from "@mokly/model";

import { propertyOf } from "../dom_methods.js";
import type { PageDocument, PageTemplate } from "../page_types.js";

import { boundedJson, object, shape, type JsonObject } from "./values.js";

const LIVE_DIRECTORY = `/${currentDocumentPath("mokly.live/")}`;

function moduleAddress(
  value: unknown,
  documentUrl: Location,
): string | undefined {
  if (typeof value !== "string" || !value || /\s|\\|\p{Cc}/u.test(value))
    return;
  if (value.startsWith("//") || /^[A-Za-z][A-Za-z\d+.-]*:/.test(value)) return;
  try {
    const url = new URL(value, documentUrl.href);
    if (
      url.origin === documentUrl.origin &&
      url.pathname.startsWith(LIVE_DIRECTORY) &&
      !url.pathname.endsWith("/") &&
      !/%2f|%5c/i.test(url.pathname)
    )
      return url.href;
  } catch {
    return;
  }
}

export interface LiveMap {
  module: string;
  data: JsonObject;
}

export function readLiveMap(
  doc: PageDocument,
  location: Location,
): LiveMap | undefined {
  const maps = doc.querySelectorAll("template[data-mokly-live-map]");
  if (maps.length !== 1) return;
  const map = maps[0] as PageTemplate;
  if (propertyOf(map, "parentElement") !== doc.head) return;
  const value = boundedJson(map.content.textContent);
  if (
    !object(value) ||
    !shape(value, 3) ||
    value.version !== 1 ||
    !object(value.data)
  )
    return;
  const module = moduleAddress(value.module, location);
  if (module) return { module, data: value.data };
}
