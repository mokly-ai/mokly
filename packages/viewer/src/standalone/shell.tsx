/** The standalone Browse shell: index loading, the shell store and its chrome. */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { CatalogueReadModel } from "@mokly/model";
import { RootState, ShellLayout } from "@mokly/ui/shell-layout";

import { deploymentCheck, loadDeploymentFile } from "../catalogue/sources.js";
import { MoklyVersionError } from "../catalogue/version_error.js";
import { CatalogueBoundary } from "../shell/catalogue_boundary.js";
import type { ComparisonEnvironment } from "../shell/comparison_context.js";
import { storedScrollTogether } from "../shell/comparison_scroll_preference.js";
import { CatalogueNav } from "../shell/nav.js";
import { usePanelBounds } from "../shell/nav_resize.js";
import { RetryContent, useRetryFocus } from "../shell/retry_focus.js";
import { useShellRoot } from "../shell/root_context.js";
import { routeFromUrl } from "../shell/routes.js";
import { useCanvasLayoutParts } from "../shell/sheets.js";
import { ShellStoreProvider } from "../shell/store.js";
import { persistDisclosures } from "../shell/store_actions.js";
import { useShellStore } from "../shell/store_context.js";
import { useShellBindings } from "../shell/store_interactions.js";
import type { ShellInitialState } from "../shell/store_state.js";
import { TopBar } from "../shell/top_bar.js";
import { ShellMain } from "../shell/views.js";

import {
  fetchStandaloneIndex,
  standaloneDataSource,
  type StandaloneWindow,
} from "./data_source.js";
import type { EffectiveAppearance } from "./startup.js";
import {
  useStandaloneAppearance,
  type StandaloneAppearance,
} from "./use_appearance.js";
import { VersionFailure } from "./version_failure.js";

type IndexState =
  | { kind: "loading" }
  | { kind: "ready"; index: CatalogueReadModel }
  | { kind: "failed" }
  | { kind: "version"; error: MoklyVersionError };

/** The browser surface of the standalone shell. */
export type ShellWindow = Window & typeof globalThis & StandaloneWindow;

/**
 * Fetch the index, then render the shell. A version failure replaces it, and
 * an index that the shell cannot render shows the failure state.
 */
export function StandaloneShell({
  preferences,
  win,
  initialAppearance = {
    theme: "auto",
    scheme: preferences.colorScheme ?? "light",
  },
}: {
  preferences: ShellInitialState;
  win: ShellWindow;
  initialAppearance?: EffectiveAppearance;
}) {
  const appearance = useStandaloneAppearance(win, initialAppearance);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<IndexState>({ kind: "loading" });
  const focus = useRetryFocus();
  useEffect(() => {
    const controller = new AbortController();
    void fetchStandaloneIndex(win, controller.signal).then(
      (index) => {
        if (!controller.signal.aborted) setState({ kind: "ready", index });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState(
          error instanceof MoklyVersionError
            ? { kind: "version", error }
            : { kind: "failed" },
        );
      },
    );
    return () => controller.abort();
  }, [attempt, win]);
  const root = { kind: "standalone", theme: appearance.theme } as const;
  if (state.kind === "version")
    return (
      <VersionFailure
        error={state.error}
        reload={() => win.location.reload()}
        root={root}
      />
    );
  if (state.kind === "failed")
    return (
      <RootState
        onRetry={focus.retry(() => {
          setState({ kind: "loading" });
          setAttempt((value) => value + 1);
        })}
        root={root}
        state="failed"
      />
    );
  if (state.kind === "loading")
    return <RootState focusRef={focus.status} root={root} state="loading" />;
  return (
    <CatalogueBoundary onFailure={() => setState({ kind: "failed" })}>
      <RetryContent value={focus}>
        <ReadyShell
          appearance={appearance}
          index={state.index}
          onVersionError={(error) => setState({ kind: "version", error })}
          preferences={preferences}
          win={win}
        />
      </RetryContent>
    </CatalogueBoundary>
  );
}

function ReadyShell({
  appearance,
  index,
  onVersionError,
  preferences,
  win,
}: {
  appearance: StandaloneAppearance;
  index: CatalogueReadModel;
  onVersionError(error: MoklyVersionError): void;
  preferences: ShellInitialState;
  win: ShellWindow;
}) {
  const [source] = useState(() =>
    standaloneDataSource(win, index.live === undefined),
  );
  const comparison = useMemo<ComparisonEnvironment>(() => {
    // The same-origin credentials of `ownOriginFetch`, for any request input.
    const fetch: ComparisonEnvironment["fetch"] = (input, init) =>
      win.fetch(input, { ...init, credentials: "same-origin" });
    return {
      baseUrl: win.location.origin,
      delivery: () =>
        index.live
          ? { kind: "live" }
          : { kind: "pinned", comparisonUrl: index.comparisonUrl },
      fetch,
      ...(index.live === undefined
        ? {
            deploymentCheck: deploymentCheck(
              index.deploymentId,
              (signal) =>
                loadDeploymentFile(
                  new URL("/", win.location.href),
                  signal,
                  fetch,
                ),
              () => win.location.reload(),
            ),
          }
        : {}),
      scrollTogether: storedScrollTogether(() => win.localStorage),
    };
  }, [index, win]);
  return (
    <ShellStoreProvider
      comparisonEnvironment={comparison}
      context={{ embedded: false }}
      index={index}
      initialState={{ ...preferences, colorScheme: appearance.scheme }}
      interactive
      onVersionError={onVersionError}
      route={(catalogue) => routeFromUrl(catalogue, new URL(win.location.href))}
      source={source}
    >
      <StandaloneShellContents appearance={appearance} />
    </ShellStoreProvider>
  );
}

/** The standalone chrome: the top bar, navigation, the main region and status. */
export function StandaloneShellContents({
  appearance: supplied,
}: {
  appearance?: StandaloneAppearance;
}) {
  const store = useShellStore();
  const appearance = supplied ?? {
    ready: false,
    theme: store.context.theme ?? "auto",
    scheme: store.state.selection.colorScheme,
  };
  const shellRoot = useShellRoot();
  const localShell = useRef<HTMLDivElement>(null);
  const shell = shellRoot?.elements.root ?? localShell;
  usePanelBounds(shell);
  useShellBindings(shell, store);
  // A reader's choice or a system change sets the preview scheme too, also a
  // choice whose effective scheme is unchanged. The first render keeps the
  // scheme that the route or the appearance started, and a route that names
  // a scheme later never changes the appearance.
  const applied = useRef({
    scheme: appearance.scheme,
    theme: appearance.theme,
  });
  useLayoutEffect(() => {
    const { scheme, theme } = applied.current;
    if (scheme === appearance.scheme && theme === appearance.theme) return;
    applied.current = { scheme: appearance.scheme, theme: appearance.theme };
    store.selectColorScheme(appearance.scheme);
  }, [appearance.scheme, appearance.theme]);
  const { selection, disclosures } = store.state;
  useEffect(
    () => persistDisclosures(selection, disclosures, true),
    [disclosures, selection],
  );
  const canvas = useCanvasLayoutParts();
  return (
    <ShellLayout
      announcement={store.state.announcement}
      {...canvas}
      colorScheme={store.state.selection.colorScheme}
      resizing={shellRoot?.resizing}
      main={
        <ShellMain
          catalogue={store.catalogue}
          context={store.context}
          view={store.state.route.view}
        />
      }
      mainHref="#mb-main"
      navigation={<CatalogueNav context={store.context} />}
      ref={shellRoot?.ref ?? shell}
      statusId="mb-status"
      theme={appearance.theme}
      topBar={<TopBar appearance={appearance} catalogue={store.catalogue} />}
    />
  );
}
