import { pageDocument, propertyOf } from "../dom_methods.js";
import type { FrameAdapter } from "../frame_adapter.js";
import { DEFAULT_CANVAS_KEYS, normalizeCanvasKeys } from "../keyboard.js";
import type { CanvasPointerState } from "../probe/canvas_pointer.js";
import { elementInspection, sessionIds } from "../probe/elements.js";
import { probeRuntime } from "../probe/runtime.js";

import { layerObjects } from "./element_layers.js";
import { FrameError } from "./frame_error.js";
import { frameUrl, temporaryFrameUrl } from "./frame_mount.js";
import { frameEvents, frameUsage } from "./frame_usage.js";
import { localFrameAccess } from "./same_origin_access.js";
import { mountLocalDocument } from "./same_origin_mount.js";
import { classifyLocalActivation } from "./same_origin_navigation.js";

export function localFramePath(frame: HTMLIFrameElement): string | undefined {
  return localFrameAccess(frame).pathname();
}

/** Script-disabled local mounts report geometry and picks without drawing. */
export function sameOriginAdapter(): FrameAdapter {
  return localAdapter(frameUrl);
}

/** Private local adapter for authenticated in-memory component previews. */
export function temporaryPreviewAdapter(): FrameAdapter {
  return localAdapter(temporaryFrameUrl);
}

function localAdapter(resolveUrl: typeof frameUrl): FrameAdapter {
  return {
    async mount(frame, view) {
      const win = frame.ownerDocument.defaultView;
      if (!win) throw new FrameError("unavailable");
      const url = resolveUrl(frame, view, win.location.origin);
      let usage = frameUsage(view.usage);
      const { canvasInput } = view;
      let canvasScroll = view.canvasScroll;
      let canvasKeys: readonly string[] =
        view.canvasKeys === undefined
          ? DEFAULT_CANVAS_KEYS
          : normalizeCanvasKeys(view.canvasKeys);
      let inspecting = false;
      view.signal?.throwIfAborted();
      // One counter for the mount: a later document's ids follow the earlier
      // ones, so no id of the new document names an element of an old list.
      const nextId = sessionIds();
      let documents = 0;
      const mounting = mountLocalDocument(
        frame,
        url,
        (doc, emit) => {
          const elements = elementInspection(pageDocument(doc), nextId);
          const pointerState: CanvasPointerState = {};
          const start = (layersChanged = false) => {
            const runtime = probeRuntime(
              propertyOf(doc, "defaultView")!,
              usage,
              win,
              classifyLocalActivation,
              emit,
              { elements, layersChanged, pointerState },
            );
            runtime.__inspect(inspecting);
            runtime.__canvasKeys(canvasKeys);
            return runtime;
          };
          // Each later document changes every layer that the host listed.
          let runtime = start(documents++ > 0);
          let subscribed = false;
          const subscribe = (enabled: boolean) => {
            subscribed = enabled;
            runtime.__subscribe(
              enabled ? frameEvents(usage, canvasInput, canvasScroll) : [],
            );
          };
          return {
            list: () => runtime.__list(),
            scroll: (key) => runtime.__scroll(key),
            scrollBy: (deltaY) => runtime.__scrollBy(deltaY),
            boxModel: (key) => runtime.__boxModel(key),
            contentBox: () => runtime.__contentBox(),
            listLayers: () => layerObjects(runtime.__listLayers()),
            listElements: (elements) => runtime.__listElements(elements),
            elementBoxModel: (element) => runtime.__elementBoxModel(element),
            scrollToElement: (element) => runtime.__scrollToElement(element),
            pickElements: (active) => runtime.__pickElements(active),
            highlight: (keys, mode) => runtime.__highlight(keys, mode),
            subscribe,
            canvasScroll(forward) {
              canvasScroll = forward;
              subscribe(subscribed);
            },
            canvasKeys(names) {
              if (!canvasInput) return;
              canvasKeys = normalizeCanvasKeys(names);
              runtime.__canvasKeys(canvasKeys);
            },
            inspect(on) {
              inspecting = on;
              runtime.__inspect(on);
            },
            updateUsage(next) {
              const metadata = frameUsage(next);
              runtime.__dispose();
              // The session ids of the document outlive the runtime.
              elements.__invalidate();
              usage = metadata;
              runtime = start();
              subscribe(subscribed);
            },
            dispose: () => runtime.__dispose(),
          };
        },
        view.signal,
        view.onEvent,
      );
      return mounting;
    },
  };
}
