import type { Viewport } from "@mokly/mokly";

import { sandboxTones } from "../../../fixtures/agent-session";
import {
  checkouts,
  localCopy,
  shownCheckout,
} from "../../../fixtures/local-mode";
import type { LocalCheckout } from "../../../fixtures/local-mode";
import { publicationTones } from "../../../fixtures/publications";

import type { LocalSignIn } from "./local-bar";
import {
  CloudGroups,
  CloudMessage,
  switcherPath,
} from "./local-switcher-cloud";
import type { CloudRows } from "./local-switcher-cloud";
import { LocalLinks, LocalViewer, localPath } from "./local-viewer";
import { PanelList } from "./panel-rows";
import type { PanelRow } from "./panel-rows";
import { ViewerPanelScreen } from "./screen";
import { SwitcherSearch } from "./switcher-screen";

// status: "ahead" (local mode)

/**
 * Where a checkout's row leads: a running checkout's live screens, and the
 * start of one that starts or stopped, because the window shows the start
 * until the host runs.
 */
function checkoutDestination(checkout: LocalCheckout): string {
  return checkout.host === "running" ? localPath : localPath + "/host";
}

/**
 * What each host state's row says, with the dot in the tone of the pill's
 * mark for that state: Live as the Local mark, Starting as the Starting mark,
 * and Stopped as the none mark.
 */
const hostRows = {
  running: { word: localCopy.states.live, tone: sandboxTones.live },
  starting: { word: localCopy.states.starting, tone: sandboxTones.starting },
  stopped: { word: localCopy.states.stopped, tone: publicationTones.none },
} as const satisfies Record<
  LocalCheckout["host"],
  { word: string; tone: PanelRow["status"] }
>;

/**
 * The rows of the Local group: one for each checkout, with its branch in
 * mono, and under it the pill's word for its host and its folder. The
 * checkout that Cal reads says Current, and the desktop search's keys start
 * on it.
 */
function checkoutRows(viewport: Viewport): PanelRow[] {
  return checkouts.map((checkout) => {
    const current = checkout.id === shownCheckout.id;
    const host = hostRows[checkout.host];
    return {
      id: "local-" + checkout.id,
      title: checkout.branch,
      form: "reference",
      detail: host.word + " · " + checkout.folder,
      status: host.tone,
      active: current && viewport === "desktop",
      ...(current
        ? { current: true, mark: "Current" }
        : { to: checkoutDestination(checkout) }),
    };
  });
}

/**
 * The switcher of a checkout, over the local viewer in the Mac app's
 * window: the search, then the Local group of the repository's checkouts,
 * then the matched project's branches and pull requests, or what stands in
 * their place. A local row works in every case.
 */
function LocalSwitcherPage({
  viewport,
  screen,
  rows,
}: {
  viewport: Viewport;
  screen: string;
  rows: CloudRows;
}) {
  const signIn: LocalSignIn =
    rows === "signed-out" ? "signed-out" : "signed-in";
  return (
    <>
      <ViewerPanelScreen
        id="product/viewer/switcher"
        state="default"
        viewport={viewport}
        title="Branches and checkouts"
        close={localPath}
        screen={screen}
        search={
          <SwitcherSearch
            value=""
            disabled={false}
            viewport={viewport}
            label={localCopy.switcher.search}
          />
        }
        keys={{ rowActive: viewport === "desktop" }}
        beneath={<LocalViewer viewport={viewport} signIn={signIn} layered />}
        macApp
      >
        <div className="fo-panel-stack">
          <section className="fo-ref-group">
            <span className="fo-group-label">{localCopy.group}</span>
            <PanelList label={localCopy.group} rows={checkoutRows(viewport)} />
          </section>
          {rows === "listed" ? <CloudGroups /> : <CloudMessage rows={rows} />}
        </div>
      </ViewerPanelScreen>
      <LocalLinks current={screen} />
    </>
  );
}

/** Signed in, beside the matched project's branches. */
export function LocalSwitcherScreen({ viewport }: { viewport: Viewport }) {
  return (
    <LocalSwitcherPage
      viewport={viewport}
      screen={switcherPath}
      rows="listed"
    />
  );
}

/** Signed out: the checkouts, and Sign in for the published branches. */
export function LocalSwitcherSignedOutScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <LocalSwitcherPage
      viewport={viewport}
      screen={switcherPath + "/signed-out"}
      rows="signed-out"
    />
  );
}

/** Signed in, but the checkout matches no project: Create project. */
export function LocalSwitcherNoProjectScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <LocalSwitcherPage
      viewport={viewport}
      screen={switcherPath + "/no-project"}
      rows="no-project"
    />
  );
}

/** Offline: the checkouts, and the offline line with Try again. */
export function LocalSwitcherOfflineScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <LocalSwitcherPage
      viewport={viewport}
      screen={switcherPath + "/offline"}
      rows="offline"
    />
  );
}

/**
 * Mokly answers the read of the session or of the matched project with a
 * failure: the checkouts, and the cloud switcher's failure with Try again.
 */
export function LocalSwitcherFailedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <LocalSwitcherPage
      viewport={viewport}
      screen={switcherPath + "/failed"}
      rows="failed"
    />
  );
}
