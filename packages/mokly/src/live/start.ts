import {
  Fragment,
  Suspense,
  createElement,
  isValidElement,
  useLayoutEffect,
} from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";

import type { RenderContext, Renderer } from "../authoring/types.js";

import { viewContext } from "./authoring.js";
import { liveRenderData } from "./data.js";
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
    const { entry, props, viewport, colorScheme, variant, linkBase, links } =
      liveRenderData(data);
    const context: RenderContext = { viewport, colorScheme };
    const slots = definition.variants?.find(
      ({ slug }) => slug === variant,
    )?.slots;
    const supplied = { ...structuredClone(props), ...slots };
    const adapter = definition.render;
    function View() {
      return adapter(supplied, context);
    }
    const node = createElement(View);
    const output = renderer
      ? renderer({
          ...context,
          node,
          props,
          entry: { ...entry, kind: definition.kind },
        })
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
      liveLinkAddress(linkBase, links),
      failed,
    );
  };
}

function mount(
  node: ReactNode,
  address: ReturnType<typeof liveLinkAddress>,
  failed: () => void,
): Promise<void> {
  const body = document.body;
  const content = [...body.childNodes];
  const container = document.createElement("div");
  container.style.display = "contents";
  const links = documentLinks(container, address);
  return new Promise((resolve, reject) => {
    let state: "starting" | "ready" | "failed" = "starting";
    const root = createRoot(container, { onUncaughtError: restore });
    function restore(error: unknown) {
      if (state === "failed") return;
      const ready = state === "ready";
      state = "failed";
      links.disconnect();
      if (container.parentNode === body) body.replaceChildren(...content);
      queueMicrotask(() => root.unmount());
      if (ready) failed();
      else reject(error);
    }
    function Commit() {
      useLayoutEffect(() => {
        if (state !== "starting") return;
        body.replaceChildren(container);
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
    root.render(
      createElement(
        Suspense,
        { fallback: null },
        createElement(Fragment, null, createElement(Commit), node),
      ),
    );
  });
}
