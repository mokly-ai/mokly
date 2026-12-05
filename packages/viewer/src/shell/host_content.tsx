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

function HostSlotOutlet({ name }: { name: keyof ViewerSlots }) {
  const slots = useContext(HostSlots);
  return name === "sidePanel" || name === "stageOverlay"
    ? slots?.[name]?.content
    : slots?.[name];
}

export interface HostSlotLayout {
  changesStart: boolean;
  emptyState: boolean;
  sidePanelWidth: CSSProperties["width"];
  overlayPointerEvents: "none" | "auto" | undefined;
}

export function useHostSlotLayout(
  slots: ViewerSlots | undefined,
): HostSlotLayout {
  const changesStart = slots?.changesStart !== undefined;
  const emptyState = slots?.emptyState !== undefined;
  const sidePanelWidth = slots?.sidePanel?.width;
  const overlayPointerEvents = slots?.stageOverlay?.pointerEvents;
  return useMemo(
    () => ({ changesStart, emptyState, sidePanelWidth, overlayPointerEvents }),
    [changesStart, emptyState, sidePanelWidth, overlayPointerEvents],
  );
}

const fixedOutlets = {
  topBarStart: <HostSlotOutlet name="topBarStart" />,
  topBarCenter: <HostSlotOutlet name="topBarCenter" />,
  topBarEnd: <HostSlotOutlet name="topBarEnd" />,
  railStart: <HostSlotOutlet name="railStart" />,
  railEnd: <HostSlotOutlet name="railEnd" />,
};

export const changesStartOutlet = <HostSlotOutlet name="changesStart" />;

export function useLayoutSlots(
  layout: HostSlotLayout | undefined,
): EmbeddedSlots {
  return useMemo(
    () => ({
      ...fixedOutlets,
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
