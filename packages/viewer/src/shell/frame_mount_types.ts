import type { FrameAdapter, FrameEvent, MountedFrame } from "@mokly/frame";
import type { CatalogueUsage } from "@mokly/model";

import type { CanvasInputListener } from "./canvas_input.js";
import type { FrameLayout } from "./frame_layout_context.js";
import type { ShellFrameIdentity } from "./frame_registry.js";
import type { FrameElement, FrameStandby } from "./frame_standby_record.js";

export interface MountedFrameInput {
  adapter?: FrameAdapter;
  /** The base of the frame's source with `adapter`, else the registry's. */
  baseUrl?: string | URL | undefined;
  /** The record of the frame's element, whose load a new mount starts. */
  element?: FrameElement | undefined;
  enabled: boolean;
  /** Advances when the frame element is replaced to load changed bytes. */
  generation?: number;
  identity: ShellFrameIdentity;
  layout?: FrameLayout;
  sources?: readonly string[];
  /**
   * Receives the canvas input that the frame's document forwards, with the
   * frame element. With it, each mount asks its adapter for canvas input,
   * and no other listener receives that input. When the hook disposes of or
   * replaces the mount, the listener hears `canvas-blur`, so the frame's
   * focus state ends with its document: disposal itself sends nothing.
   */
  onCanvasInput?: CanvasInputListener | undefined;
  /**
   * With `onCanvasInput`, whether the frame's document forwards its plain
   * wheel to the canvas in place of its own scroll, because the frame is
   * not the canvas's active frame. A change reaches the mounted document.
   */
  forwardScroll?: boolean | undefined;
  onEvent?(event: FrameEvent): void;
  /**
   * Hears once for each document that the frame mounts, when the document's
   * session is ready. `signal` aborts when that session ends, such as when
   * the frame loads another document. The listener must not throw.
   */
  onReady?: FrameReadyListener | undefined;
  source: string | undefined;
  /**
   * The standby whose element the frame's element is at this generation.
   * The mount of its page becomes the frame's session, with no new load.
   */
  standby?: FrameStandby | undefined;
  usage: CatalogueUsage;
  /**
   * Whether the frame waits before it loads its next document, such as for
   * a deployment check, while its element still shows the earlier one. The
   * frame then reports `loading`, so its page takes no input.
   */
  waiting?: boolean | undefined;
}

/** Hears of a mounted document whose session is ready. */
export type FrameReadyListener = (
  mounted: MountedFrame,
  signal: AbortSignal,
) => void;
