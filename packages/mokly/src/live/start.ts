import {
  Fragment,
  createElement,
  isValidElement,
  startTransition,
  useLayoutEffect,
} from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";

import type { RenderContext, Renderer } from "../authoring/types.js";

import { viewContext } from "./authoring.js";
import { liveRenderData } from "./data.js";
import type { RuntimeData } from "./data.js";
import { documentLinks } from "./document-links.js";
import { liveLinkAddress } from "./link-values.js";

export interface LiveStart {
  data: Record<string, unknown>;
  failed(): void;
}

interface LiveDefinition {
  kind: "screen" | "component";
  render(props: Record<string, unknown>, context: RenderContext): ReactNode;
  variants?: readonly { slug: string; slots?: Record<string, ReactNode> }[];
}

export function startView(definition: LiveDefinition, renderer?: Renderer) {
  return async ({ data, failed }: LiveStart): Promise<void> => {
    const input = await liveRenderData(data);
    const { props, viewport, colorScheme, variant } = input;
    const context: RenderContext = { viewport, colorScheme };
    const slots = definition.variants?.find(
      ({ slug }) => slug === variant,
    )?.slots;
    const supplied = { ...structuredClone(props), ...slots };
    const adapter = definition.render;
    function View() {
      return adapter(supplied, context);
    }
    await renderLiveView(View, input, definition.kind, renderer, failed);
  };
}

export async function renderLiveView(
  View: () => ReactNode,
  { entry, props, viewport, colorScheme, linkBase, routes }: RuntimeData,
  kind: LiveDefinition["kind"],
  renderer: Renderer | undefined,
  failed: () => void,
): Promise<void> {
  const context = { viewport, colorScheme };
  const node = createElement(View);
  const output = renderer
    ? renderer({ ...context, node, props, entry: { ...entry, kind } })
    : node;
  const rendered =
    output &&
    typeof output === "object" &&
    !isValidElement(output) &&
    "node" in output
      ? output.node
      : output;
  await mount(
    createElement(viewContext.Provider, { value: context }, rendered),
    liveLinkAddress(linkBase, routes),
    failed,
  );
}

function mount(
  node: ReactNode,
  address: ReturnType<typeof liveLinkAddress>,
  failed: () => void,
): Promise<void> {
  const body = document.body;
  const content = [...body.childNodes];
  const links = documentLinks(body, address);
  return new Promise((resolve, reject) => {
    let state: "starting" | "ready" | "failed" = "starting";
    const root = createRoot(document.createDocumentFragment(), {
      onUncaughtError: restore,
    });
    function restore(error: unknown) {
      if (state === "failed") return;
      const ready = state === "ready";
      state = "failed";
      links.disconnect();
      queueMicrotask(() => {
        try {
          root.unmount();
        } finally {
          if (
            content.length !== body.childNodes.length ||
            content.some((child, index) => child !== body.childNodes[index])
          )
            body.replaceChildren(...content);
          if (ready) failed();
          else reject(error);
        }
      });
    }
    function Commit() {
      useLayoutEffect(() => {
        if (state !== "starting") return;
        for (const child of content)
          if (child.parentNode === body) child.remove();
        queueMicrotask(() => {
          if (state !== "starting") return;
          try {
            links.connect();
            state = "ready";
            resolve();
          } catch (error) {
            restore(error);
          }
        });
      }, []);
      return null;
    }
    const portal = createPortal(
      createElement(Fragment, null, createElement(Commit), node),
      body,
    );
    startTransition(() => root.render(portal));
  });
}
