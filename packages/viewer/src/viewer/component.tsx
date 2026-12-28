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
  type MoklyVersionError,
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
import type { ShellRoute } from "../shell/routes.js";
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
  type SourceEvents,
  type ViewerSource,
} from "./shown_source.js";
import { useSourceFailure } from "./source_failure.js";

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
  const shownRef = useRef<ViewerSource>(undefined);
  const installed = shownRef.current;
  const identity = useSourceIdentity(
    props,
    props.frameAdapter ?? adapter,
    installed?.identity,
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
    installed?.identity.indexKey === identity.indexKey ? installed : undefined,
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
  const [route, setRoute] = useState<ShellRoute>();
  const requested = useRequestedSource({
    key: source.key,
    identity,
    installed,
    loaded: source.loaded,
    props,
    live: liveSource,
    resume: source.resume,
    events: sourceEvents,
  });
  const hasFallback = liveSource !== undefined && props.liveStart !== undefined;
  const { shown, error: handoffError } = useShownSource(
    requested,
    route,
    hasFallback,
    source.prepareAgain,
  );
  const shownSource = shown?.source;
  const [renderFailure, setRenderFailure] = useState<{
    source: ViewerSource | undefined;
    cause: undefined;
  }>();
  const [detailVersion, setDetailVersion] = useState<{
    source: ViewerSource | undefined;
    cause: MoklyVersionError;
  }>();
  const onVersionError = useCallback(
    (cause: MoklyVersionError) =>
      setDetailVersion({ source: shownSource, cause }),
    [shownSource],
  );
  const shownVersion =
    detailVersion &&
    detailVersion.source === shownSource &&
    requested === shownSource
      ? detailVersion
      : undefined;
  const cannotRender =
    renderFailure && renderFailure.source === shownSource
      ? renderFailure
      : undefined;
  const failure = source.error ?? cannotRender ?? handoffError ?? shownVersion;
  const failed =
    cannotRender || (failure !== undefined && (!shown || !hasFallback));
  shownRef.current = shownSource;
  const replaced = useCallback(
    () => shownRef.current !== shownSource,
    [shownSource],
  );
  const reload = source.reload;
  const onLiveDeploymentChanged = useCallback(
    (resume: LiveViewerResume) => {
      if (!replaced() && shownSource?.identity.sourceKey === identity.sourceKey)
        reload(resume);
    },
    [identity.sourceKey, reload, replaced, shownSource],
  );
  const controlled = useRef(props.selection !== undefined);
  const invalidMode =
    controlled.current !== (props.selection !== undefined) ||
    (props.selection !== undefined &&
      (!props.onSelectionChange || props.defaultSelection !== undefined));
  const versionError = useSourceFailure({
    callbacks,
    failure,
    invalidMode,
    key: cannotRender && failure === cannotRender ? shownSource : source.key,
    retained: shown !== undefined && !failed,
    retry: source.retry,
  });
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
      onFailure={() =>
        setRenderFailure({ source: shownSource, cause: undefined })
      }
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
                        onRouteChange={setRoute}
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
