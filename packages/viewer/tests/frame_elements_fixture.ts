import type { ElementCheck, FrameAdapter, MountedFrame } from "@mokly/frame";
import type { CatalogueUsage, ElementMapV1 } from "@mokly/model";

import type { FrameElementMapIdentity } from "../src/shell/frame_element_cache.js";
import type { FrameElementState } from "../src/shell/frame_element_session.js";
import {
  ShellFrameRegistry,
  type ShellFrameSession,
} from "../src/shell/frame_registry.js";

export const origin = "https://catalogue.test";
export const documentKey = "a".repeat(64);
export const savedView = { kind: "document", documentKey } as const;
export const readyUsage = {
  status: "ready",
  instances: [],
  ranges: [],
  slots: [],
} satisfies CatalogueUsage;
export const map: ElementMapV1 = {
  schemaVersion: 1,
  count: 1,
  tagChecksum: 4052844837,
  strings: ["main"],
  regions: [],
  rows: [[0, 0, null, null, null, null, null, 2166136261]],
};

export function atMapUrl(url: string, body: unknown = map, status = 200) {
  const response = Response.json(body, { status });
  Object.defineProperty(response, "url", { value: url });
  return response;
}

const adapter: FrameAdapter = {
  async mount() {
    throw new Error("Add the fixture session directly to its registry.");
  },
};

export function elementRegistry(answer = atMapUrl) {
  const reads: { url: string; credentials?: RequestCredentials | undefined }[] =
    [];
  const registry = new ShellFrameRegistry(adapter, origin, {
    credentials: "same-origin",
    environment: {
      baseUrl: origin,
      fetch: async (input, init) => {
        const url = String(input);
        reads.push({ url, credentials: init?.credentials });
        return answer(url);
      },
    },
  });
  return { registry, reads };
}

export function elementMount(
  check: (input: ElementCheck) => Promise<void> = async () => undefined,
): Required<Pick<MountedFrame, "listElementBoundaries" | "checkElements">> &
  MountedFrame {
  return {
    dispose() {},
    highlight: async () => undefined,
    listInstanceBoundaries: async () => [],
    scrollTo: async () => undefined,
    subscribe: () => () => undefined,
    checkElements: check,
    listElementBoundaries: async () => [],
    elementBoxModel: async () => null,
    scrollToElement: async () => undefined,
    pickElements: async () => undefined,
  };
}

export function addFrame(
  registry: ShellFrameRegistry,
  {
    identity = savedView,
    loading,
    mounted = elementMount(),
    usage = readyUsage,
    shown = true,
  }: {
    identity?: FrameElementMapIdentity | null;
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
    ...(identity ? { elementMapIdentity: identity } : {}),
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
