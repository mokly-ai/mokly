import { useCallback, useContext, useMemo, useRef } from "react";

import {
  MoklyViewer,
  postMessageAdapter,
  serveLiveSource,
} from "@mokly/viewer";
import type { MoklyLiveViewerProps, ViewerError } from "@mokly/viewer";

import { viewerHostProps } from "../layout/drag-covers";

import { packageSlots } from "./bar";
import {
  catalogueArtifactOrigin,
  catalogueIndexUrl,
} from "./catalogue-source.web";
import type { ViewerHostProps } from "./host";
import { fromPackageSelection, toPackageSelection } from "./package-selection";
import { PlaceholderViewer } from "./placeholder";
import { CatalogueSourceContext } from "./source-context";

/**
 * Mount the viewer with the source the stage has opened.
 *
 * A publication uses the host's index, detail reader and transport. Live
 * screens use the session host's URLs and Serve source. The adapter follows
 * the origin. The stage receives version errors from both sources.
 */
export function ViewerHost(props: ViewerHostProps) {
  const {
    catalogue,
    selection,
    onSelectionChange,
    theme,
    status,
    slots,
    holdReady = false,
    panel,
    viewerRef,
  } = props;
  const fallback = useRef({ status, stageMessage: props.stageMessage });
  const sources = useContext(CatalogueSourceContext);
  if (status !== "ready") {
    fallback.current = { status, stageMessage: props.stageMessage };
  }
  const source =
    catalogue?.kind === "publication" ? catalogue.source : undefined;
  const live = catalogue?.kind === "live" ? catalogue : undefined;
  const origin = live?.origin ?? source?.origin;
  const root = useMemo(
    () => (origin === undefined ? undefined : catalogueArtifactOrigin(origin)),
    [origin],
  );
  const liveTransport = live?.transport;
  const liveSources = useMemo<
    Pick<MoklyLiveViewerProps, "index" | "live" | "transport"> | undefined
  >(
    () =>
      root && liveTransport
        ? {
            index: catalogueIndexUrl(root),
            live: serveLiveSource({ origin: root.origin }),
            transport: liveTransport,
          }
        : undefined,
    [root, liveTransport],
  );
  const frameOrigin = root?.origin;
  const frameAdapter = useMemo(
    () =>
      frameOrigin === undefined
        ? undefined
        : postMessageAdapter({ frameOrigin }),
    [frameOrigin],
  );
  const packaged = useMemo(() => toPackageSelection(selection), [selection]);
  const change = useCallback(
    (next: Parameters<typeof fromPackageSelection>[0]) => {
      onSelectionChange?.(fromPackageSelection(next));
    },
    [onSelectionChange],
  );
  const onLiveError = live?.onError;
  const error = useCallback(
    (reported: ViewerError) => {
      onLiveError?.(reported);
      if (source === undefined) return;
      sources?.report(source, reported);
    },
    [onLiveError, source, sources],
  );

  const sourceProps =
    root && catalogue?.kind === "publication"
      ? {
          index: catalogue.index,
          baseUrl: root,
          detail: catalogue.detail,
          transport: catalogue.transport,
        }
      : liveSources;
  if (status !== "ready" || !sourceProps || !frameAdapter) {
    return <PlaceholderViewer {...props} />;
  }
  if (holdReady) {
    return (
      <PlaceholderViewer
        {...props}
        status={fallback.current.status}
        stageMessage={fallback.current.stageMessage}
      />
    );
  }

  // The wrapper's mark lets the Mac window's drag check find what the package
  // draws, with no package selector.
  return (
    <div className="fo-published-viewer" {...viewerHostProps}>
      <MoklyViewer
        key={live && `${live.origin}:${live.mountKey}`}
        {...sourceProps}
        frameAdapter={frameAdapter}
        theme={theme}
        selection={packaged}
        onSelectionChange={change}
        onError={error}
        slots={packageSlots(slots)}
        ref={viewerRef}
        {...(panel?.tab === undefined
          ? { onPanelTabChange: panel?.onChange }
          : { panelTab: panel.tab, onPanelTabChange: panel.onChange })}
      />
    </div>
  );
}
