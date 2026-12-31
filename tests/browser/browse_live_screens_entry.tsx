/**
 * The host page of `browse_live_screens.spec.ts`: it mounts the public
 * `MoklyViewer` on its own origin over a static build on the frame origin,
 * with `postMessageAdapter`, on the desktop light frame of the counter
 * screen.
 */

import { createRoot } from "react-dom/client";

import { MoklyViewer, postMessageAdapter } from "@mokly/viewer";
import type { CatalogueReadModel } from "@mokly/viewer";

const { frameOrigin } = window as unknown as { frameOrigin: string };
const response = await fetch(new URL("/mokly-viewer/index.json", frameOrigin));
const index = (await response.json()) as CatalogueReadModel;

createRoot(document.getElementById("viewer")!).render(
  <MoklyViewer
    index={index}
    baseUrl={frameOrigin}
    detail={(path) =>
      new URL(`/mokly-viewer/entries/${path}.json`, frameOrigin)
    }
    frameAdapter={postMessageAdapter({ frameOrigin })}
    defaultSelection={{
      screenPath: "demo/counter",
      viewport: "desktop",
      colorScheme: "light",
    }}
  />,
);
