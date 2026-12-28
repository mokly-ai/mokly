import type { ReactNode } from "react";

import type {
  EntryDetailV6,
  FrameErrorCode,
  FrameEvent,
  MoklyViewerHandle,
  MoklyViewerProps,
  ViewerHostTab,
  ViewerSelection,
  ViewerTheme,
} from "@mokly/viewer";

import type { MarkerTarget } from "../../packages/viewer/src/shell/host_targets.js";
import type { HarnessHostTab } from "../../packages/viewer/tests/browser_host_tab.js";

export interface ViewerHost {
  ref: { current: MoklyViewerHandle };
  props: MoklyViewerProps;
  details: Record<string, EntryDetailV6>;
  events: { name: string; value: unknown }[];
  render(): void;
  setMarkers(markers: readonly MarkerTarget[]): void;
  setSelection(value: ViewerSelection): void;
  setTheme(theme: ViewerTheme): void;
}
interface Harness {
  start(id: string, options?: Record<string, unknown>): ViewerHost;
  get(id: string): ViewerHost;
  remove(id: string): void;
  /** The host tab that the harness makes of `options`. */
  hostTab(options: HarnessHostTab): ViewerHostTab;
  /** Commit the renders of `change` before the next line of the caller. */
  flush(change: () => void): void;
  /** Host content that throws `error` while it renders. */
  thrower(error: unknown): ReactNode;
}
interface FrameHookHarness {
  emit(id: string, event: FrameEvent): string[];
  highlight(id: string): Promise<void>;
  ready(id: string): Promise<string>;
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
  snapshot(id: string): {
    activeSubscriptions: number;
    disposals: number;
    mounts: number;
    pendingMounts: number;
    pendingUpdates: number;
    sessionStatus: string | undefined;
    sessions: number;
    status: string;
    highlightedKeys: string[];
    updateStatuses: string[];
    usageRevision: number;
    usageStatus: string | undefined;
  };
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
declare global {
  interface Window {
    frameHookHarness: FrameHookHarness;
    viewerHarness: Harness;
  }
}
