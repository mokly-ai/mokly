import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type {
  DesktopLocalBridge,
  LocalCheckout,
  LocalRepositories,
  LocalRepository,
} from "../../../../desktop/src/local-bridge";
import { localRoot } from "../../local/add-history";
import { readLocalBridge } from "../../local/bridge";
import { localStore } from "../../local/store";
import {
  useAddressPathname,
  useAddressSearch,
  writeAddress,
} from "../../navigation/address";
import { localCheckoutId, localPath } from "../../navigation/local-path";
import { readQuery } from "../../navigation/query";
import { usePreviewScheme } from "../../theme/scheme";
import {
  localPanels,
  readViewerState,
  viewerHref,
} from "../../viewer/selection";
import { NotFoundScreen } from "../app/not-found-screen";

import { LocalIndex } from "./local-index";
import { LocalViewerScreen } from "./local-viewer-screen";
import { LocalWait } from "./local-wait";

/**
 * Local mode's routes, which only the desktop app's bridge opens: `/local`
 * exactly for the first run and the steps of an add, and
 * `/local/{checkoutId}` for one checkout. Every other local address, and every
 * local address in a browser, is not found.
 */
export function LocalRoute() {
  const pathname = useAddressPathname();
  const checkoutId = localCheckoutId(pathname);
  const local = readLocalBridge();
  if (local.status === "unavailable") return <NotFoundScreen />;
  if (pathname === localRoot) return <LocalIndex bridge={local.bridge} />;
  if (checkoutId === null) return <NotFoundScreen />;
  return <LocalAddress bridge={local.bridge} checkoutId={checkoutId} />;
}

const beforeRead = () => undefined;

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

  const pathname = useAddressPathname();
  const scheme = usePreviewScheme();
  const search = useAddressSearch();
  const defaults = useMemo(() => ({ scheme, publication: false }), [scheme]);
  const { state, corrected } = useMemo(
    () => readViewerState(readQuery(search), defaults, localPanels),
    [search, defaults],
  );
  const repository = snapshot?.repositories.find((item) =>
    item.checkouts.some((checkout) => checkout.id === checkoutId),
  );
  const checkout = repository?.checkouts.find((item) => item.id === checkoutId);
  useEffect(() => {
    if (!checkout || !corrected) return;
    writeAddress(
      viewerHref(localPath(checkoutId), state, defaults, localPanels, search),
      true,
    );
  }, [checkout, corrected, checkoutId, state, defaults, search]);
  if (!snapshot) return <LocalWait />;
  if (!repository || !checkout) return <NotFoundScreen />;
  return (
    <OpenCheckout
      key={checkoutId}
      bridge={bridge}
      snapshot={snapshot}
      repository={repository}
      checkout={checkout}
      address={{ pathname, search, state, defaults }}
    />
  );
}

/**
 * Open a checkout's host once for this mount, and show the checkout, or not
 * found when the bridge no longer knows it.
 */
function OpenCheckout({
  bridge,
  snapshot,
  repository,
  checkout,
  address,
}: {
  bridge: DesktopLocalBridge;
  snapshot: LocalRepositories;
  repository: LocalRepository;
  checkout: LocalCheckout;
  address: Parameters<typeof LocalViewerScreen>[0]["address"];
}) {
  const pending = useRef<ReturnType<DesktopLocalBridge["open"]> | undefined>(
    undefined,
  );
  const [missing, setMissing] = useState(false);
  const { id } = checkout;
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
    <LocalViewerScreen
      bridge={bridge}
      snapshot={snapshot}
      repository={repository}
      checkout={checkout}
      address={address}
    />
  );
}
