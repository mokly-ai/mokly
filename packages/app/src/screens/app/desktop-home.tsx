import { useRouter } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";

import type { DesktopLocalBridge } from "../../../../desktop/src/local-bridge";
import { localRoot } from "../../local/add-history";
import { dashboardStart } from "../../local/start-rule";
import { localStore } from "../../local/store";
import { readLastCheckout } from "../../navigation/last-opened";
import { localPath } from "../../navigation/local-path";
import { useSession } from "../../session/context";

import { HomeWait, Resolver } from "./home-resolver";

const beforeRead = () => undefined;

/**
 * `/dashboard` in the desktop app. The checkout that the window showed last
 * opens at once, with no wait for the session. Otherwise the start waits for
 * the session read: signed out, or after the read failed, it opens the main
 * worktree of the first repository that has a checkout, or the first run
 * with nothing to open. Signed in, it resolves as in a browser, with Projects
 * open while the app has nothing to open.
 */
export function DesktopHome({ bridge }: { bridge: DesktopLocalBridge }) {
  const store = localStore(bridge);
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    beforeRead,
  );
  useEffect(() => {
    void store.refresh();
  }, [store]);
  const router = useRouter();
  const { state: session } = useSession();
  const start =
    snapshot === undefined
      ? undefined
      : dashboardStart(snapshot, readLastCheckout(), session.status);
  const target =
    start?.kind === "checkout"
      ? localPath(start.checkoutId)
      : start?.kind === "first-run"
        ? localRoot
        : undefined;
  useEffect(() => {
    if (target !== undefined) router.replace(target);
  }, [target, router]);

  if (start?.kind === "cloud" && session.status === "signed-in")
    return <Resolver user={session.session.user} projects={start.projects} />;
  return <HomeWait identity={{ kind: "waiting" }} />;
}
