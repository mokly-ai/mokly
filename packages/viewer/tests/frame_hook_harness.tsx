/** Browser harness for React frame lifecycle regression tests. */

import { StrictMode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import { sameOriginAdapter } from "@mokly/frame";
import type { FrameErrorCode, FrameEvent } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";
import type { CatalogueUsage } from "@mokly/model";

import { useMountedShellFrame } from "../src/shell/frame_mount_hook.js";
import {
  ShellFrameRegistryProvider,
  useOptionalShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import { generatedUsage } from "../src/shell/stage_sources.js";

import {
  createMountedFrame,
  mountFrame,
  previewUsage,
  type HookHost,
} from "./frame_hook_fakes.js";

const hosts = new Map<string, HookHost>();

interface FrameHookSnapshot {
  activeSubscriptions: number;
  disposals: number;
  mounts: number;
  pendingMounts: number;
  pendingUpdates: number;
  /** The status of the registry session, which inspection reads. */
  sessionStatus: string | undefined;
  sessions: number;
  /** The status that the hook renders. */
  status: string;
  highlightedKeys: string[];
  updateStatuses: string[];
  usageRevision: number;
  usageStatus: string | undefined;
}

interface FrameHookHarness {
  /**
   * Send one event through the latest mount and render its result. Returns
   * the event types, or the error codes, that reached the registry listeners.
   */
  emit(id: string, event: FrameEvent): string[];
  highlight(id: string): Promise<void>;
  ready(id: string): Promise<string>;
  /** Reject the pending mount, with a frame error when a code is given. */
  rejectMount(id: string, code?: FrameErrorCode): void;
  rejectUpdate(id: string): void;
  replaceDocument(id: string, kind: "identity" | "source"): void;
  remove(id: string): void;
  renderUsage(
    id: string,
    status: "pending" | "unavailable",
    snapshot?: string,
  ): void;
  renderUsageWhileMountFinishes(
    id: string,
    status: "pending" | "unavailable",
  ): void;
  rerender(id: string): void;
  resolveMount(id: string): void;
  resolveUpdate(id: string): void;
  retry(id: string): void;
  snapshot(id: string): FrameHookSnapshot;
  start(
    id: string,
    options?: {
      deferredMount?: boolean;
      deferredUpdates?: boolean;
      generatedUsage?: boolean;
      builtIn?: boolean;
      strict?: boolean;
      supportsUsageUpdates?: boolean;
    },
  ): void;
}

/** Install the frame-only harness alongside the public viewer harness. */
export function installFrameHookHarness(): void {
  const browser = window as typeof window & {
    frameHookHarness: FrameHookHarness;
  };
  browser.frameHookHarness = {
    emit: (id, event) => {
      const { receive, registry } = requiredHost(id);
      if (!receive || !registry) throw new Error(`No frame mount for ${id}`);
      const delivered: string[] = [];
      const unsubscribe = registry.subscribeEvents((_session, received) =>
        delivered.push(
          received.type === "error" ? received.code : received.type,
        ),
      );
      try {
        flushSync(() => receive(event));
      } finally {
        unsubscribe();
      }
      return delivered;
    },
    highlight: async (id) => {
      const mounted = requiredHost(id).registry?.values()[0]?.mounted;
      await mounted?.highlight(["instance"], "highlight");
    },
    ready: (id) => {
      const session = requiredHost(id).registry?.values()[0];
      if (!session) return Promise.resolve("missing");
      return session.ready.then(
        () => "ready",
        (error: unknown) =>
          error && typeof error === "object" && "code" in error
            ? String(error.code)
            : "rejected",
      );
    },
    rejectMount: (id, code) =>
      requiredHost(id)
        .pendingMounts.shift()
        ?.reject(code ? new FrameError(code) : new Error("mount failed")),
    rejectUpdate: (id) =>
      requiredHost(id).pendingUpdates.shift()?.reject(new Error("obsolete")),
    replaceDocument: (id, kind) => {
      const host = requiredHost(id);
      host.documentIdentity++;
      if (kind === "source")
        host.source = `/static/mokly-generated/frame-hook-${host.documentIdentity}/index.html`;
      renderHost(host);
    },
    remove: (id) => {
      const host = requiredHost(id);
      host.root.unmount();
      host.element.remove();
    },
    renderUsage: (id, status, snapshot) => {
      const host = requiredHost(id);
      const retained = snapshot ? host.usageSnapshots.get(snapshot) : undefined;
      host.usage = retained ?? { status };
      if (snapshot && !retained) host.usageSnapshots.set(snapshot, host.usage);
      renderHost(host);
    },
    renderUsageWhileMountFinishes: (id, status) => {
      const host = requiredHost(id);
      const registry = host.registry;
      if (!registry) throw new Error(`No frame registry for ${id}`);
      const unsubscribe = registry.subscribe(() => {
        const session = registry.values()[0];
        if (!session?.mounted || session.status !== "loading") return;
        unsubscribe();
        queueMicrotask(() =>
          flushSync(() => {
            host.usage = { status };
            renderHost(host);
          }),
        );
      });
    },
    rerender: (id) => renderHost(requiredHost(id)),
    resolveMount: (id) => {
      const host = requiredHost(id);
      const pending = host.pendingMounts.shift();
      if (!pending) return;
      pending.resolve(createMountedFrame(host));
    },
    resolveUpdate: (id) => requiredHost(id).pendingUpdates.shift()?.resolve(),
    retry: (id) => requiredHost(id).retry?.(),
    snapshot: (id) => {
      const host = requiredHost(id);
      const session = host.registry?.values()[0];
      return {
        activeSubscriptions: host.activeSubscriptions,
        disposals: host.disposals,
        mounts: host.mounts,
        pendingMounts: host.pendingMounts.length,
        pendingUpdates: host.pendingUpdates.length,
        sessionStatus: session?.status,
        sessions: host.registry?.values().length ?? 0,
        status: host.status,
        highlightedKeys: [...host.highlightedKeys],
        updateStatuses: [...host.updateStatuses],
        usageRevision: session?.usageRevision ?? 0,
        usageStatus: session?.usage.status,
      };
    },
    start: (id, options = {}) => {
      const builtIn = options.builtIn ?? false;
      const element = document.createElement("section");
      element.id = id;
      document.body.append(element);
      const host: HookHost = {
        activeSubscriptions: 0,
        adapter: builtIn
          ? sameOriginAdapter()
          : {
              mount: (_frame, view) => {
                host.receive = view.onEvent;
                return mountFrame(host);
              },
            },
        deferredMount: options.deferredMount ?? false,
        deferredUpdates: options.deferredUpdates ?? false,
        disposals: 0,
        documentIdentity: 0,
        element,
        mounts: 0,
        ...(options.generatedUsage ? { previewUsage: previewUsage() } : {}),
        pendingMounts: [],
        pendingUpdates: [],
        receive: undefined,
        registry: undefined,
        retry: undefined,
        root: createRoot(element),
        source: builtIn
          ? "/static/mokly-generated/home/index.mobile.html"
          : "/static/mokly-generated/frame-hook/index.html",
        status: "unavailable",
        strict: options.strict ?? false,
        supportsUsageUpdates: options.supportsUsageUpdates ?? true,
        updateStatuses: [],
        usage: { status: "unavailable" },
        usageSnapshots: new Map(),
        highlightedKeys: [],
      };
      hosts.set(id, host);
      renderHost(host);
    },
  };
}

function renderHost(host: HookHost): void {
  const frame = (
    <ShellFrameRegistryProvider adapter={host.adapter}>
      <RegistryCapture host={host} />
      <HookFrame
        host={host}
        key={host.documentIdentity}
        usage={
          host.previewUsage
            ? generatedUsage({
                colorScheme: "light",
                path: "/mokly-viewer/components/renders/preview.html",
                usage: host.previewUsage,
                viewport: "desktop",
              })
            : host.usage
        }
      />
    </ShellFrameRegistryProvider>
  );
  host.root.render(host.strict ? <StrictMode>{frame}</StrictMode> : frame);
}

function RegistryCapture({ host }: { host: HookHost }) {
  host.registry = useOptionalShellFrameRegistry();
  return null;
}

function HookFrame({ host, usage }: { host: HookHost; usage: CatalogueUsage }) {
  const mounted = useMountedShellFrame({
    enabled: true,
    identity: {
      entryPath: `frame-hook-${host.documentIdentity}`,
    },
    onEvent: () => undefined,
    source: host.source,
    usage,
  });
  host.status = mounted.status;
  host.retry = mounted.retry;
  return (
    <iframe
      data-frame-hook-status={mounted.status}
      ref={mounted.frameRef}
      sandbox="allow-same-origin"
      src="about:blank"
      title="Frame hook"
    />
  );
}

function requiredHost(id: string): HookHost {
  const host = hosts.get(id);
  if (!host) throw new Error(`Unknown frame hook host: ${id}`);
  return host;
}
