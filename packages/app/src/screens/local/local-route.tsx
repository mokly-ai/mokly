import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type {
  DesktopLocalBridge,
  LocalCheckout,
} from "../../../../desktop/src/local-bridge";
import { useDocumentTitle } from "../../layout/document-title";
import { readLocalBridge } from "../../local/bridge";
import { localStore } from "../../local/store";
import {
  useAddressPathname,
  useAddressSearch,
  writeAddress,
} from "../../navigation/address";
import { localCheckoutId, localPath } from "../../navigation/local-path";
import { readQuery } from "../../navigation/query";
import { usePreviewScheme, useReaderScheme } from "../../theme/scheme";
import type { ViewerSelection } from "../../viewer/host";
import { PlaceholderViewer } from "../../viewer/placeholder";
import {
  localPanels,
  readViewerState,
  viewerHref,
} from "../../viewer/selection";
import { NotFoundScreen } from "../app/not-found-screen";
import { ViewerBody, ViewerMain } from "../viewer/body";

import { LocalStage } from "./local-stage";
import type { LocalViewerProps } from "./local-stage";

export function LocalRoute() {
  const checkoutId = localCheckoutId(useAddressPathname());
  const local = readLocalBridge();
  if (checkoutId === null || local.status === "unavailable")
    return <NotFoundScreen />;
  return <LocalAddress bridge={local.bridge} checkoutId={checkoutId} />;
}

const beforeRead = () => undefined;
const viewerScreen = "folio-root fo-viewer-screen";

function LocalAddress({
  bridge,
  checkoutId,
}: {
  bridge: DesktopLocalBridge;
  checkoutId: string;
}) {
  const store = localStore(bridge);
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    beforeRead,
  );
  useEffect(() => {
    void store.refresh();
  }, [store, checkoutId]);

  const theme = useReaderScheme();
  const scheme = usePreviewScheme();
  const search = useAddressSearch();
  const defaults = useMemo(() => ({ scheme, publication: false }), [scheme]);
  const { state, corrected } = useMemo(
    () => readViewerState(readQuery(search), defaults, localPanels),
    [search, defaults],
  );
  const change = useCallback(
    (selection: ViewerSelection) => {
      writeAddress(
        viewerHref(
          localPath(checkoutId),
          { ...state, selection },
          defaults,
          localPanels,
          search,
        ),
        true,
      );
    },
    [checkoutId, state, defaults, search],
  );
  const repository = snapshot?.repositories.find((item) =>
    item.checkouts.some((checkout) => checkout.id === checkoutId),
  );
  const checkout = repository?.checkouts.find((item) => item.id === checkoutId);
  useEffect(() => {
    if (checkout && corrected) change(state.selection);
  }, [checkout, corrected, change, state]);

  const viewer = {
    theme,
    selection: state.selection,
    onSelectionChange: change,
  };
  if (!snapshot)
    return (
      <div className={viewerScreen}>
        <ViewerMain beneath={false}>
          <PlaceholderViewer {...viewer} status="loading" />
        </ViewerMain>
      </div>
    );
  if (!repository || !checkout) return <NotFoundScreen />;
  return (
    <OpenCheckout
      key={checkoutId}
      bridge={bridge}
      repositoryName={repository.name}
      checkout={checkout}
      viewer={viewer}
    />
  );
}

function OpenCheckout({
  bridge,
  repositoryName,
  checkout,
  viewer,
}: {
  bridge: DesktopLocalBridge;
  repositoryName: string;
  checkout: LocalCheckout;
  viewer: LocalViewerProps;
}) {
  const pending = useRef<ReturnType<DesktopLocalBridge["open"]> | undefined>(
    undefined,
  );
  const [missing, setMissing] = useState(false);
  const { id, host } = checkout;
  useDocumentTitle(missing ? undefined : repositoryName);
  useEffect(() => {
    // React may restart the effect while this mount still owns its open call.
    const opened = (pending.current ??= bridge.open(id));
    let attached = true;
    void opened.then((state) => {
      if (attached && state === null) setMissing(true);
    });
    return () => {
      attached = false;
    };
  }, [bridge, id]);

  if (missing) return <NotFoundScreen />;
  return (
    <div className={viewerScreen}>
      <ViewerBody
        beneath={false}
        heading={repositoryName}
        stage={<LocalStage host={host} viewer={viewer} />}
      />
    </div>
  );
}
