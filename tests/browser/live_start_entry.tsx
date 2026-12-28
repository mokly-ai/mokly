/**
 * The host page of `embedded_live_start.spec.ts`: it mounts the public
 * `MoklyViewer` on the stored screens of the Serve catalogue whose origin
 * serves the page, with a live start whose state the spec sets.
 * `window.liveStart(state)` sets the state, `window.starts` counts the calls
 * of `start()`, and `window.showSource(kind)` gives the same viewer the live
 * or the stored screens.
 */

import { createRoot } from "react-dom/client";

import { MoklyViewer, sameOriginAdapter, serveLiveSource } from "@mokly/viewer";
import type { CatalogueReadModel, ViewerLiveStart } from "@mokly/viewer";

declare global {
  interface Window {
    starts: number;
    liveStart(state: ViewerLiveStart["state"]): void;
    showSource(kind: "live" | "stored"): Promise<void>;
  }
}

const origin = location.origin;
const indexUrl = new URL("/mokly-viewer/index.json", origin);
const shared = {
  defaultSelection: {
    screenPath: "card",
    viewport: "desktop",
    colorScheme: "light",
  },
  frameAdapter: sameOriginAdapter(),
} as const;

const response = await fetch(indexUrl);
const { live: _live, ...index } = (await response.json()) as CatalogueReadModel;
const stored = {
  index,
  baseUrl: origin,
  detail: (path: string) =>
    new URL(`/mokly-viewer/entries/${path}.json`, origin),
};

const element = document.createElement("section");
element.id = "viewer";
element.style.cssText = "height:900px;width:1400px;position:relative";
document.body.append(element);
const root = createRoot(element);
let state: ViewerLiveStart["state"] = "idle";
let shown: "live" | "stored" = "stored";
window.starts = 0;

function render() {
  root.render(
    shown === "live" ? (
      <MoklyViewer
        index={indexUrl}
        live={serveLiveSource({ origin })}
        {...shared}
      />
    ) : (
      <MoklyViewer
        {...stored}
        {...shared}
        liveStart={{ state, start: () => (window.starts += 1) }}
      />
    ),
  );
}

window.liveStart = (next) => {
  state = next;
  render();
};
window.showSource = async (kind) => {
  shown = kind;
  render();
};
render();
