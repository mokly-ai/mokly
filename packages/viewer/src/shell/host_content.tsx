import { createContext, useContext, useMemo } from "react";
import type { CSSProperties, ReactNode, Ref } from "react";

import type { EmbeddedSlots } from "@mokly/ui/embedded-layout";

import type {
  MoklyViewerHandle,
  ViewerMarker,
  ViewerSlots,
} from "../host/types.js";

const HostSlots = createContext<ViewerSlots | undefined>(undefined);
const NO_MARKERS: readonly ViewerMarker[] = [];
export const HostMarkers = createContext(NO_MARKERS);
export const HostHandleRef = createContext<Ref<MoklyViewerHandle> | undefined>(
  undefined,
);

/** Host content can render without rebuilding the shell that places it. */
export function HostContentProvider({
  children,
  handleRef,
  markers,
  slots,
}: {
  children: ReactNode;
  handleRef: Ref<MoklyViewerHandle> | undefined;
  markers: readonly ViewerMarker[] | undefined;
  slots: ViewerSlots | undefined;
}) {
  return (
    <HostHandleRef value={handleRef}>
      <HostMarkers value={markers ?? NO_MARKERS}>
        <HostSlots value={slots}>{children}</HostSlots>
      </HostMarkers>
    </HostHandleRef>
  );
}

function HostSlotOutlet({
  name,
}: {
  name: Exclude<keyof ViewerSlots, "hostTabs">;
}) {
  const slots = useContext(HostSlots);
  return name === "sidePanel" || name === "stageOverlay"
    ? slots?.[name]?.content
    : slots?.[name];
}

export interface HostSlotLayout {
  changesStart: boolean;
  emptyState: boolean;
  statusEnd: boolean;
  sidePanelWidth: CSSProperties["width"];
  overlayPointerEvents: "none" | "auto" | undefined;
}

export function useHostSlotLayout(
  slots: ViewerSlots | undefined,
): HostSlotLayout {
  const changesStart = slots?.changesStart !== undefined;
  const emptyState = slots?.emptyState !== undefined;
  const statusEnd = slots?.statusEnd !== undefined;
  const sidePanelWidth = slots?.sidePanel?.width;
  const overlayPointerEvents = slots?.stageOverlay?.pointerEvents;
  return useMemo(
    () => ({
      changesStart,
      emptyState,
      statusEnd,
      sidePanelWidth,
      overlayPointerEvents,
    }),
    [changesStart, emptyState, statusEnd, sidePanelWidth, overlayPointerEvents],
  );
}

type FixedOutlets = Pick<
  EmbeddedSlots,
  "topBarStart" | "topBarCenter" | "topBarEnd" | "railStart" | "railEnd"
>;

let fixedOutlets: FixedOutlets | undefined;
let changesStart: ReactNode;
let statusEnd: ReactNode;

/**
 * The outlets of the slots that never change, made once at the first render
 * and kept, so that the layout gets the same elements on each render. An
 * import of the viewer creates no React element.
 */
function fixedSlotOutlets(): FixedOutlets {
  return (fixedOutlets ??= {
    topBarStart: <HostSlotOutlet name="topBarStart" />,
    topBarCenter: <HostSlotOutlet name="topBarCenter" />,
    topBarEnd: <HostSlotOutlet name="topBarEnd" />,
    railStart: <HostSlotOutlet name="railStart" />,
    railEnd: <HostSlotOutlet name="railEnd" />,
  });
}

/** The outlet of the Changes tab's start slot, made once at its first use. */
export function changesStartOutlet(): ReactNode {
  return (changesStart ??= <HostSlotOutlet name="changesStart" />);
}

/** The outlet of the entry status slot, made once at its first use. */
export function statusEndOutlet(): ReactNode {
  return (statusEnd ??= <HostSlotOutlet name="statusEnd" />);
}

export function useLayoutSlots(
  layout: HostSlotLayout | undefined,
): EmbeddedSlots {
  return useMemo(
    () => ({
      ...fixedSlotOutlets(),
      emptyState: layout?.emptyState ? (
        <HostSlotOutlet name="emptyState" />
      ) : undefined,
      sidePanel: {
        content: <HostSlotOutlet name="sidePanel" />,
        width: layout?.sidePanelWidth,
      },
      stageOverlay: layout?.overlayPointerEvents && {
        content: <HostSlotOutlet name="stageOverlay" />,
        pointerEvents: layout.overlayPointerEvents,
      },
    }),
    [layout],
  );
}
