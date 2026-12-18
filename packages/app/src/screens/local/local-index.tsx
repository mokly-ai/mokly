import { useRouter } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";

import type { DesktopLocalBridge } from "../../../../desktop/src/local-bridge";
import { useAddStep } from "../../local/add-history";
import { localIndexStart } from "../../local/start-rule";
import { localStore } from "../../local/store";
import { useAddFlow } from "../../local/use-add-flow";
import { writeAddress } from "../../navigation/address";
import { readLastCheckout } from "../../navigation/last-opened";
import { localPath } from "../../navigation/local-path";
import { dashboardPath } from "../../navigation/paths";
import { useSession } from "../../session/context";

import { FirstRunScreen } from "./first-run-screen";
import { LocalWait } from "./local-wait";

const beforeRead = () => undefined;

/**
 * `/local` exactly, in the desktop app: the step of an add that the address
 * names, or else the start of local mode. It opens the checkout that the
 * window showed last, else the main worktree of the first repository that
 * has a checkout. With nothing to open, a signed-in app goes to `/dashboard`,
 * and any other app shows the first run.
 */
export function LocalIndex({ bridge }: { bridge: DesktopLocalBridge }) {
  const store = localStore(bridge);
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    beforeRead,
  );
  useEffect(() => {
    void store.refresh();
  }, [store]);
  const step = useAddStep(store);
  const flow = useAddFlow(bridge);
  const router = useRouter();
  const { state: session } = useSession();
  const start =
    snapshot === undefined || step !== undefined
      ? undefined
      : localIndexStart(snapshot, readLastCheckout(), session.status);
  const checkoutId = start?.kind === "checkout" ? start.checkoutId : undefined;
  const toDashboard = start?.kind === "dashboard";
  useEffect(() => {
    // Local mode's own pages are one route, whose address is written.
    if (checkoutId !== undefined) writeAddress(localPath(checkoutId), true);
    else if (toDashboard) router.replace(dashboardPath);
  }, [checkoutId, toDashboard, router]);

  const homeFolder = snapshot?.homeFolder ?? "";
  if (step !== undefined || start?.kind === "first-run")
    return (
      <FirstRunScreen
        shown={step}
        onChange={(key, next) => store.setStep(key, next)}
        flow={flow}
        homeFolder={homeFolder}
      />
    );
  return <LocalWait />;
}
