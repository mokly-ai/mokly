import {
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  MoklyViewer,
  postMessageAdapter,
  serveLiveSource,
} from "@mokly/viewer";
import type {
  CatalogueReadModel,
  DetailSource,
  FrameAdapter,
  MoklyLiveViewerProps,
  MoklyViewerHandle,
  StageSelection,
  StageViewEvent,
  ViewerError,
  ViewerSourceChange,
  ViewerTransport,
} from "@mokly/viewer";

import { viewerHostProps } from "../layout/drag-covers";

import { packageSlots } from "./bar";
import {
  catalogueArtifactOrigin,
  catalogueIndexUrl,
} from "./catalogue-source.web";
import type { ViewerHostProps, ViewerPresence } from "./host";
import { fromPackageSelection, toPackageSelection } from "./package-selection";
import { PlaceholderViewer } from "./placeholder";
import { SingleKeysContext, useSingleKeySwitch } from "./single-key-switch";
import { CatalogueSourceContext } from "./source-context";

const noChanges = () => () => undefined;
const nobody: ReturnType<ViewerPresence["canvas"]> = {
  cursors: [],
  selections: [],
  readers: [],
};
const noOne = () => nobody;

interface SourceFrame {
  origin: string;
  adapter: FrameAdapter;
}

/** The source of the mounted viewer, with the frame boundary of its origin. */
interface MountedSource {
  sourceProps:
    | Pick<MoklyLiveViewerProps, "index" | "live" | "transport">
    | {
        index: CatalogueReadModel;
        baseUrl: URL;
        detail: DetailSource;
        transport?: ViewerTransport;
      };
  frame: SourceFrame;
  onError: (error: ViewerError) => void;
  onSourceFailure?: (error: ViewerError) => void;
  tag: object;
}

/**
 * Mount the viewer with the source the stage has opened.
 *
 * A publication uses the host's index, detail reader and transport. Live
 * screens use the session host's URLs and Serve source. The adapter follows
 * the origin. The stage receives version errors from both sources. A change
 * of source keeps the mounted viewer: while the stage loads the new source,
 * the old one stays on the stage with no card.
 * Presence supplies remote cursors and selections and receives local stage updates.
 * The cloud's keys join the package's, and this device keeps the package's
 * Single-key shortcuts switch.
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
    presence,
    panel,
    viewerRef,
    hostKeys,
  } = props;
  const fallback = useRef({ status, stageMessage: props.stageMessage });
  const held = useRef<MountedSource>(undefined);
  const installedFrame = useRef<SourceFrame>(undefined);
  const [sourceFrames] = useState(() => new WeakMap<object, SourceFrame>());
  // The switch lives above the package, so it survives a remount of it.
  const singleKeys = useSingleKeySwitch();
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
  const frame = useMemo(() => {
    if (frameOrigin === undefined) return undefined;
    const installed = installedFrame.current;
    return installed?.origin === frameOrigin
      ? installed
      : { origin: frameOrigin, adapter: postMessageAdapter({ frameOrigin }) };
  }, [frameOrigin]);
  const packaged = useMemo(() => toPackageSelection(selection), [selection]);
  const composed = useMemo(() => packageSlots(slots), [slots]);
  const stage = presence?.stage;
  const handleRef = useMemo(() => {
    if (!stage) return viewerRef;
    if (!viewerRef) return stage;
    return (handle: MoklyViewerHandle | null) => {
      stage(handle);
      if (typeof viewerRef !== "function") {
        viewerRef.current = handle;
        return;
      }
      const cleanup = viewerRef(handle);
      if (typeof cleanup === "function")
        return () => {
          stage(null);
          cleanup();
        };
    };
  }, [stage, viewerRef]);
  const canvas = useSyncExternalStore(
    presence?.subscribe ?? noChanges,
    presence?.canvas ?? noOne,
    noOne,
  );
  const change = useCallback(
    (next: Parameters<typeof fromPackageSelection>[0]) => {
      onSelectionChange?.(fromPackageSelection(next));
    },
    [onSelectionChange],
  );
  const presenceView = presence?.stageViewChange;
  const { onStageView } = props;
  const stageViewChange = useCallback(
    (event: StageViewEvent) => {
      presenceView?.(event);
      onStageView?.(event);
    },
    [presenceView, onStageView],
  );
  const presenceSelection = presence?.stageSelectionChange;
  const { onStageSelection } = props;
  const stageSelectionChange = useCallback(
    (selection: StageSelection | null) => {
      presenceSelection?.(selection);
      onStageSelection?.(selection);
    },
    [presenceSelection, onStageSelection],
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
  const opened =
    status === "ready" && sourceProps && frame
      ? {
          sourceProps,
          frame,
          onError: error,
          onSourceFailure: live?.onSourceFailure,
          tag: props.sourceTag ?? frame,
        }
      : undefined;
  if (opened) sourceFrames.set(opened.tag, opened.frame);
  if (opened || status !== "loading") held.current = opened;
  const mounted = held.current;
  const { onSourceChange, onSourceClear } = props;
  const active = mounted !== undefined && !holdReady;
  useLayoutEffect(() => {
    if (!active) {
      installedFrame.current = undefined;
      onSourceClear?.();
    }
  }, [active, onSourceClear]);
  const reportSource = (event: ViewerSourceChange) => {
    if (event.kind === "installed" && event.snapshot.tag)
      installedFrame.current = sourceFrames.get(event.snapshot.tag);
    onSourceChange?.(event);
    if (event.kind === "failed") mounted?.onSourceFailure?.(event.error);
  };
  if (!mounted) return <PlaceholderViewer {...props} />;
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
      <SingleKeysContext.Provider value={singleKeys.singleKeyShortcuts}>
        <MoklyViewer
          {...mounted.sourceProps}
          liveStart={props.liveStart}
          frameAdapter={mounted.frame.adapter}
          theme={theme}
          selection={packaged}
          onSelectionChange={change}
          onError={mounted.onError}
          sourceTag={mounted.tag}
          onSourceChange={reportSource}
          slots={composed}
          ref={handleRef}
          remoteCursors={canvas.cursors}
          remoteSelections={canvas.selections}
          readers={canvas.readers}
          onStagePointer={presence?.stagePointer}
          onStageViewChange={stageViewChange}
          markers={props.markers}
          onMarkerChange={props.onMarkerChange}
          onPickStart={props.onPickStart}
          onPickEnd={props.onPickEnd}
          onStageSelectionChange={stageSelectionChange}
          hostKeys={hostKeys}
          {...singleKeys}
          onSearchKey={props.onSearchKey}
          {...(panel?.tab === undefined
            ? { onPanelTabChange: panel?.onChange }
            : { panelTab: panel.tab, onPanelTabChange: panel.onChange })}
        />
      </SingleKeysContext.Provider>
    </div>
  );
}
