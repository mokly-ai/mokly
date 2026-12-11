import type { ElementLayers, FrameAdapter, MountedFrame } from "@mokly/frame";
import type { CatalogueUsage } from "@mokly/model";

import type { FrameElementState } from "../src/shell/frame_element_session.js";
import {
  ShellFrameRegistry,
  type ShellFrameSession,
} from "../src/shell/frame_registry.js";

export const origin = "https://catalogue.test";
export const documentKey = "a".repeat(64);
export const readyUsage = {
  status: "ready",
  instances: [],
  ranges: [],
  slots: [],
} satisfies CatalogueUsage;
/** The layers of a page whose `body` holds one `main`, with session id 1. */
export const layers: ElementLayers = {
  layers: [
    {
      element: 1,
      tag: "main",
      namespace: "html",
      parent: null,
      region: null,
      id: null,
      className: null,
      text: 2166136261,
    },
  ],
  places: [],
};

const adapter: FrameAdapter = {
  async mount() {
    throw new Error("Add the fixture session directly to its registry.");
  },
};

export function elementRegistry() {
  return { registry: new ShellFrameRegistry(adapter, origin) };
}

/** A mount with every element method, whose lists `list` answers. */
export function elementMount(
  list: () => Promise<ElementLayers> = async () => layers,
): Required<Pick<MountedFrame, "listElementBoundaries" | "listElements">> &
  MountedFrame {
  return {
    dispose() {},
    highlight: async () => undefined,
    listInstanceBoundaries: async () => [],
    scrollTo: async () => undefined,
    subscribe: () => () => undefined,
    listElements: list,
    listElementBoundaries: async () => [],
    elementBoxModel: async () => null,
    scrollToElement: async () => undefined,
    pickElements: async () => undefined,
  };
}

/** A mount whose lists the test counts and answers in turn. */
export function countedMount(
  ...answers: readonly (() => Promise<ElementLayers>)[]
) {
  const counted = { lists: 0 };
  const mounted = elementMount(async () => {
    const answer = answers[Math.min(counted.lists, answers.length - 1)];
    counted.lists += 1;
    return answer ? answer() : layers;
  });
  return { counted, mounted };
}

export function addFrame(
  registry: ShellFrameRegistry,
  {
    documentKey: key = documentKey,
    loading,
    mounted = elementMount(),
    usage = readyUsage,
    shown = true,
  }: {
    /** The saved view's document key, or null for a control preview. */
    documentKey?: string | null;
    loading?: Promise<MountedFrame>;
    mounted?: MountedFrame;
    usage?: CatalogueUsage;
    shown?: boolean;
  } = {},
) {
  const visibility = { shown };
  const element: Pick<HTMLIFrameElement, "isConnected" | "getClientRects"> = {
    isConnected: true,
    getClientRects: () => ({
      length: Number(visibility.shown),
      item: () => null,
      [Symbol.iterator]: () => [].values(),
    }),
  };
  const session: ShellFrameSession = {
    controller: new AbortController(),
    element: element as HTMLIFrameElement,
    ...(key === null ? {} : { documentKey: key }),
    generation: registry.nextGeneration(),
    identity: { entryPath: "home", viewport: "desktop", colorScheme: "light" },
    ...(loading ? {} : { mounted }),
    ready: loading ?? Promise.resolve(mounted),
    source: "/home.html",
    status: loading ? "loading" : "ready",
    usage,
    usageRevision: 0,
  };
  registry.add(session);
  return { session, visibility };
}

export function elementStateChanges(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
) {
  const states: FrameElementState[] = [];
  const unsubscribe = registry.elements.subscribe(() =>
    states.push(registry.elements.getState(session)),
  );
  return { states, unsubscribe };
}
