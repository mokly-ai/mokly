import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type JSX,
} from "react";

import { sameOriginAdapter } from "@mokly/frame";
import { RootState } from "@mokly/ui/shell-layout";

import { keepEqualJson } from "../catalogue/json_values.js";
import {
  MoklyVersionError,
  VERSION_ERROR_MESSAGE,
} from "../catalogue/version_error.js";
import type { MoklyLiveViewerProps, MoklyViewerProps } from "../host/types.js";
import {
  CatalogueBoundary,
  hostErrors,
  useHostProps,
} from "../shell/catalogue_boundary.js";
import { memoryScrollTogether } from "../shell/comparison_scroll_preference.js";
import { LiveStartContext } from "../shell/component_live_start.js";
import { FrameChooser, FrameChooserContext } from "../shell/frame_chooser.js";
import {
  HostContentProvider,
  useHostSlotLayout,
} from "../shell/host_content.js";
import type { LiveViewerResume } from "../shell/live_selection.js";
import {
  CatalogueReadersContext,
  NO_CURSORS,
  NO_READERS,
  NO_SELECTIONS,
  RemoteCursorsContext,
  RemoteSelectionsContext,
} from "../shell/remote_presence.js";
import { RetryContent, useRetryFocus } from "../shell/retry_focus.js";
import {
  StagePresence,
  StagePresenceContext,
} from "../shell/stage_presence.js";
import { normalizeTheme } from "../shell/theme.js";

import {
  awaitHostBridgeFailureBarrier,
  consumeHostBridgeFailure,
} from "./host_bridge_failure.js";
import { useIndexSource, useSourceIdentity } from "./index_source.js";
import { ReadyViewer } from "./ready.js";
import {
  useRequestedSource,
  useShownSource,
  type RouteRequests,
  type SourceEvents,
} from "./shown_source.js";

/** Mount a catalogue with host-owned slots and isolated runtime state. */
export function MoklyViewer(props: MoklyLiveViewerProps): JSX.Element | null;
export function MoklyViewer(
  props: MoklyLiveViewerProps | MoklyViewerProps,
): JSX.Element | null;
export function MoklyViewer(props: MoklyViewerProps): JSX.Element | null;
export function MoklyViewer(props: MoklyLiveViewerProps | MoklyViewerProps) {
  const identifierPrefix = `mokly-${useId().replace(/[^A-Za-z0-9_-]/g, "")}-`;
  const liveSource = "live" in props ? props.live : undefined;
  const callbacks = useRef(props);
  callbacks.current = props;
  const [errors] = useState(hostErrors);
  const hosted = useHostProps(props, errors);
  const slotLayout = useHostSlotLayout(props.slots);
  const selection = useRef(props.selection);
  selection.current = liveSource
    ? props.selection
    : keepEqualJson(selection.current, props.selection);
  const defaultSelection = useRef(props.defaultSelection);
  defaultSelection.current = keepEqualJson(
    defaultSelection.current,
    props.defaultSelection,
  );
  const [presence] = useState(
    () => new StagePresence(() => hosted.callbacks.current),
  );
  const [frames] = useState(() => new FrameChooser());
  useLayoutEffect(() => presence.start(), [presence]);
  const pointerEvents = Boolean(props.onStagePointer);
  const viewEvents = Boolean(props.onStageViewChange);
  useEffect(() => presence.refresh(), [pointerEvents, presence, viewEvents]);
  const focus = useRetryFocus();
  const [adapter] = useState(sameOriginAdapter);
  const [scrollTogether] = useState(memoryScrollTogether);
  const selectedAdapter = props.frameAdapter ?? adapter;
  const identity = useSourceIdentity(
    props.index,
    props.baseUrl,
    liveSource,
    props.detail,
    selectedAdapter,
  );
  const source = useIndexSource(
    identity.indexKey,
    identity.index,
    props.baseUrl,
    identity.liveOrigin,
    () => {
      const current = callbacks.current;
      return "live" in current ? current.transport : undefined;
    },
  );
  const bridgeOwner = useRef({});
  const [bridgeFailure, setBridgeFailure] = useState<
    { drained: boolean; error: unknown } | undefined
  >();
  useEffect(() => {
    let active = true;
    const owner = bridgeOwner.current;
    const stop = consumeHostBridgeFailure(owner, (error) => {
      void awaitHostBridgeFailureBarrier(owner).then(() => {
        if (active)
          setBridgeFailure((current) => current ?? { drained: false, error });
      });
    });
    return () => {
      active = false;
      stop();
    };
  }, []);
  useEffect(() => {
    if (bridgeFailure && !bridgeFailure.drained)
      setBridgeFailure({ ...bridgeFailure, drained: true });
  }, [bridgeFailure]);
  const sourceEvents = useRef<SourceEvents>({
    deploymentChanged() {},
    detailFailed() {},
  });
  const routeRequests = useRef<RouteRequests>(undefined);
  const requested = useRequestedSource({
    key: source.key,
    sourceKey: identity.sourceKey,
    index: identity.index,
    loaded: source.loaded,
    props,
    live: liveSource,
    adapter: selectedAdapter,
    resume: source.resume,
    events: sourceEvents,
  });
  const shown = useShownSource(requested, routeRequests);
  const shownSource = shown?.source;
  // A source that the shell cannot render fails until Try again reloads it.
  const [renderFailure, setRenderFailure] = useState<{ key: unknown }>();
  const [detailVersion, setDetailVersion] = useState<{
    key: unknown;
    error: MoklyVersionError;
  }>();
  const shownKey = shownSource?.key;
  const onVersionError = useCallback(
    (error: MoklyVersionError) => setDetailVersion({ key: shownKey, error }),
    [shownKey],
  );
  const versionError =
    source.error?.cause instanceof MoklyVersionError
      ? source.error.cause
      : shownSource && detailVersion && detailVersion.key === shownKey
        ? detailVersion.error
        : undefined;
  const failed =
    source.error !== undefined ||
    versionError !== undefined ||
    (shownSource !== undefined && renderFailure?.key === shownKey);
  const shownRef = useRef(shownSource);
  shownRef.current = shownSource;
  const replaced = useCallback(
    () => shownRef.current !== shownSource,
    [shownSource],
  );
  const reload = source.reload;
  const onLiveDeploymentChanged = useCallback(
    (resume: LiveViewerResume) => {
      if (!replaced()) reload(resume);
    },
    [reload, replaced],
  );
  const controlled = useRef(props.selection !== undefined);
  const invalidMode =
    controlled.current !== (props.selection !== undefined) ||
    (props.selection !== undefined &&
      (!props.onSelectionChange || props.defaultSelection !== undefined));
  const reported = useRef<
    { key: unknown; invalid: boolean; version: unknown } | undefined
  >(undefined);
  useEffect(() => {
    if (!failed && !invalidMode) {
      reported.current = undefined;
      return;
    }
    const current = reported.current;
    if (
      current?.key === source.key &&
      current.invalid === invalidMode &&
      current.version === versionError
    )
      return;
    reported.current = {
      key: source.key,
      invalid: invalidMode,
      version: versionError,
    };
    callbacks.current.onError?.({
      code: invalidMode ? "selection" : versionError ? "version" : "catalogue",
      message: invalidMode
        ? "Remount the viewer to change how selection is managed."
        : versionError
          ? VERSION_ERROR_MESSAGE
          : "The catalogue could not be loaded. Try again.",
      ...(!invalidMode && versionError
        ? { details: versionError.message }
        : {}),
    });
  }, [failed, source.key, invalidMode, versionError]);
  if (bridgeFailure?.drained) throw bridgeFailure.error;
  if (bridgeFailure) return null;
  const root = {
    kind: "embedded",
    theme: normalizeTheme(props.theme),
  } as const;
  if (failed || invalidMode)
    return !invalidMode && versionError ? (
      <RootState message={VERSION_ERROR_MESSAGE} root={root} state="version" />
    ) : (
      <RootState
        onRetry={focus.retry(source.retry)}
        root={root}
        state="failed"
      />
    );
  if (!shown || !shownSource)
    return <RootState focusRef={focus.status} root={root} state="loading" />;
  // A change of source keeps the catcher and the shell below it.
  return (
    <CatalogueBoundary
      hostThrew={errors.threw}
      markCleanup={props.frameAdapter ? errors.mark : undefined}
      onFailure={() => setRenderFailure({ key: shownKey })}
    >
      <StagePresenceContext value={presence}>
        <RemoteCursorsContext value={props.remoteCursors ?? NO_CURSORS}>
          <RemoteSelectionsContext
            value={props.remoteSelections ?? NO_SELECTIONS}
          >
            <CatalogueReadersContext value={props.readers ?? NO_READERS}>
              <RetryContent value={focus}>
                <LiveStartContext value={props.liveStart}>
                  <FrameChooserContext value={frames}>
                    <HostContentProvider
                      handleRef={hosted.ref}
                      markers={hosted.markers}
                      slots={hosted.slots}
                    >
                      <ReadyViewer
                        bridgeOwner={bridgeOwner.current}
                        callbacks={hosted.callbacks}
                        defaultSelection={defaultSelection.current}
                        embeddedKeys={hosted.keys}
                        identifierPrefix={identifierPrefix}
                        hostTabs={hosted.tabs}
                        onLiveDeploymentChanged={onLiveDeploymentChanged}
                        onVersionError={onVersionError}
                        panelTab={props.panelTab}
                        replaced={replaced}
                        routeRequests={routeRequests}
                        scrollTogether={scrollTogether}
                        selection={selection.current}
                        shown={shown}
                        slotLayout={slotLayout}
                        sourceEvents={sourceEvents}
                        theme={root.theme}
                        hostListens={Boolean(
                          props.onInstanceHover || props.onInstanceClick,
                        )}
                        hostSearches={props.onSearchKey !== undefined}
                      />
                    </HostContentProvider>
                  </FrameChooserContext>
                </LiveStartContext>
              </RetryContent>
            </CatalogueReadersContext>
          </RemoteSelectionsContext>
        </RemoteCursorsContext>
      </StagePresenceContext>
    </CatalogueBoundary>
  );
}
