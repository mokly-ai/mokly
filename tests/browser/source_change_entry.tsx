/**
 * The host page of `source_change_host.ts`: it mounts the public
 * `MoklyViewer` on the card of the Serve catalogue whose origin serves the
 * page, first with the live screens of that Serve. `showSource("stored")` on
 * the window gives the same viewer the stored screens of the same catalogue:
 * the index object without its live fields, its detail files, and the frames
 * of the same origin. `showSource("live")` gives it the live screens again.
 */

import { createRoot } from "react-dom/client";

import { MoklyViewer, sameOriginAdapter, serveLiveSource } from "@mokly/viewer";
import type { CatalogueReadModel } from "@mokly/viewer";

declare global {
  interface Window {
    showSource(kind: "live" | "stored"): Promise<void>;
  }
}

const origin = location.origin;
const indexUrl = new URL("/mokly-viewer/index.json", origin);
const live = { index: indexUrl, live: serveLiveSource({ origin }) };
const shared = {
  defaultSelection: {
    screenPath: "card",
    viewport: "desktop",
    colorScheme: "light",
  },
  frameAdapter: sameOriginAdapter(),
} as const;

async function stored() {
  const response = await fetch(indexUrl);
  const { live: _live, ...index } =
    (await response.json()) as CatalogueReadModel;
  return {
    index,
    baseUrl: origin,
    detail: (path: string) =>
      new URL(`/mokly-viewer/entries/${path}.json`, origin),
  };
}

const element = document.createElement("section");
element.id = "viewer";
element.style.cssText = "height:900px;width:1400px;position:relative";
document.body.append(element);
const root = createRoot(element);

function show(source: typeof live | Awaited<ReturnType<typeof stored>>) {
  root.render(
    "live" in source ? (
      <MoklyViewer {...source} {...shared} />
    ) : (
      <MoklyViewer {...source} {...shared} />
    ),
  );
}

window.showSource = async (kind) => {
  show(kind === "live" ? live : await stored());
};
show(live);
