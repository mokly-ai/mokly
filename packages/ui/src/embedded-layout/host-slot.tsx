/**
 * The containers of a host's content in an embedded root. The content stays
 * the host's: the layout places it and never reaches into it.
 */

import { useLayoutEffect, useRef } from "react";
import type { CSSProperties, ReactNode, Ref } from "react";

import { useMergedRef } from "../merged-ref/merged-ref.js";

/**
 * The slots of an embedded root that hold host content: the layout's, the
 * Changes section's `changesStart`, `hostTab`, the container of each host tab,
 * which the right panel places in that tab's body, and `statusEnd`, which
 * the section's head and the entry bar place after the entry's change
 * status.
 */
export type HostSlotName =
  | "changesStart"
  | "emptyState"
  | "hostTab"
  | "railEnd"
  | "railStart"
  | "sidePanel"
  | "stageOverlay"
  | "statusEnd"
  | "topBarCenter"
  | "topBarEnd"
  | "topBarStart";

/** Whether a part draws something: React renders nothing for the others. */
export function present(part: ReactNode): boolean {
  return (
    part !== undefined &&
    part !== null &&
    typeof part !== "boolean" &&
    part !== ""
  );
}

/** A slot container, named by `data-mokly-slot`. */
export function HostSlot({
  children,
  hidden,
  name,
  ref,
  style,
}: {
  children?: ReactNode;
  hidden?: boolean | undefined;
  name: HostSlotName;
  ref?: Ref<HTMLDivElement> | undefined;
  style?: CSSProperties | undefined;
}) {
  return (
    <div data-mokly-slot={name} hidden={hidden} ref={ref} style={style}>
      {children}
    </div>
  );
}

/**
 * The host's content after an entry's change status: the `statusEnd`
 * container, or nothing for an absent slot.
 */
export function StatusEnd({
  content,
  slotRef,
}: {
  content?: ReactNode;
  /** Receives the slot's container, so the shell can tell host content apart. */
  slotRef?: Ref<HTMLDivElement> | undefined;
}) {
  return present(content) ? (
    <HostSlot name="statusEnd" ref={slotRef}>
      {content}
    </HostSlot>
  ) : null;
}

/** The host's content over the shown preview. */
export interface StageOverlayContent {
  content: ReactNode;
  /** Whether the content takes the pointer from the preview below it. */
  pointerEvents: "auto" | "none";
}

/**
 * The preview surfaces that an overlay covers: a workspace's preview, and the
 * routed canvas, which holds a use case's section or a document's reading
 * frame. The search takes the first surface in the tree's order, so a
 * workspace's preview, which holds its own canvas, keeps the overlay.
 */
const STAGE_SELECTOR =
  "[data-workspace-preview], .mbk-canvas[data-mokly-stage]";

/**
 * The stage overlay slot. It covers the shown preview surface of its stage
 * host, and it hides while the host gives no content or no preview shows. It
 * measures after each render and whenever the stage host or the preview
 * resizes.
 */
export function StageOverlay({
  ref,
  value,
}: {
  /** Receives the slot's container. */
  ref?: Ref<HTMLDivElement> | undefined;
  value?: StageOverlayContent | undefined;
}) {
  const overlay = useRef<HTMLDivElement>(null);
  const slot = useMergedRef(overlay, ref);
  useLayoutEffect(() => {
    const element = overlay.current;
    const host = element?.parentElement;
    if (!element || !host || !value) {
      if (element) element.hidden = true;
      return;
    }
    const stage = host.querySelector<HTMLElement>(STAGE_SELECTOR);
    if (!stage) {
      element.hidden = true;
      return;
    }
    const update = () => {
      const bounds = stage.getBoundingClientRect();
      const parent = host.getBoundingClientRect();
      Object.assign(element.style, {
        height: `${bounds.height}px`,
        left: `${bounds.left - parent.left}px`,
        top: `${bounds.top - parent.top}px`,
        width: `${bounds.width}px`,
      });
      element.hidden = false;
    };
    const resize = new ResizeObserver(update);
    resize.observe(host);
    resize.observe(stage);
    update();
    return () => resize.disconnect();
  });
  return (
    <HostSlot
      hidden
      name="stageOverlay"
      ref={slot}
      style={{ pointerEvents: value?.pointerEvents ?? "none" }}
    >
      {value?.content}
    </HostSlot>
  );
}
