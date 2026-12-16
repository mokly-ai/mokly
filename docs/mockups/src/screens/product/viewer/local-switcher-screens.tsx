import type { Viewport } from "@mokly/mokly";

import { agentBranches } from "../../../fixtures/agent-session";
import {
  checkouts,
  localCopy,
  shownCheckout,
} from "../../../fixtures/local-mode";
import type { LocalCheckout } from "../../../fixtures/local-mode";
import {
  branches,
  listBranches,
  pullRequests,
} from "../../../fixtures/publications";
import { Action, StateMessage } from "../page-parts";

import type { LocalSignIn } from "./local-bar";
import { LocalLinks, LocalViewer, localPath } from "./local-viewer";
import { PanelList } from "./panel-rows";
import type { PanelRow } from "./panel-rows";
import { RefGroup } from "./rows";
import { ViewerPanelScreen } from "./screen";
import { SwitcherSearch } from "./switcher-screen";

// status: "ahead" (local mode)

/** The switcher's drawing in local mode. */
const switcherPath = localPath + "/switcher";

/** What the switcher can read of the matched project's branches. */
type CloudRows = "listed" | "signed-out" | "offline" | "no-project";

/**
 * Where a checkout's row leads: a running checkout's live screens, and a
 * stopped one's start, because opening a checkout starts its host.
 */
function checkoutDestination(checkout: LocalCheckout): string {
  return checkout.host === "running" ? localPath : localPath + "/host";
}

/**
 * The rows of the Local group: one for each checkout, with its branch in
 * mono, and under it whether its host runs and its folder. The checkout that
 * Cal reads says Current, and the desktop search's keys start on it.
 */
function checkoutRows(viewport: Viewport): PanelRow[] {
  return checkouts.map((checkout) => {
    const current = checkout.id === shownCheckout.id;
    const running = checkout.host === "running";
    return {
      id: "local-" + checkout.id,
      title: checkout.branch,
      form: "reference",
      detail:
        (running ? localCopy.states.live : localCopy.states.stopped) +
        " · " +
        checkout.folder,
      status: running ? "success" : "neutral",
      active: current && viewport === "desktop",
      ...(current
        ? { current: true, mark: "Current" }
        : { to: checkoutDestination(checkout) }),
    };
  });
}

/** The matched project's published branches and pull requests. */
function CloudGroups() {
  return (
    <>
      <RefGroup
        kind="branch"
        label="Branches"
        refs={listBranches([...branches, ...agentBranches])}
        destination="product/viewer/standalone/mac-app"
        building="product/viewer/standalone/publish/publishing"
        unpublished="product/viewer/standalone/publish"
        agent="product/viewer/standalone/agent"
      />
      <RefGroup
        kind="pullRequest"
        label="Pull requests"
        refs={pullRequests}
        destination="product/viewer/pull-request"
        building="product/viewer/pull-request/publishing"
        unpublished="product/viewer/standalone/publish/pull-request"
      />
    </>
  );
}

/** The create-project step, which Create project opens. */
const createProjectPath = "product/account/choose-repository";

/**
 * In place of the published branches: Sign in while the app is signed out,
 * Create project while the checkout matches no project, and the offline line
 * with Try again while the read cannot reach Mokly.
 */
function CloudMessage({ rows }: { rows: Exclude<CloudRows, "listed"> }) {
  if (rows === "no-project")
    return (
      <StateMessage
        icon="project"
        action={
          <Action
            instance="local-switcher-create-project"
            label={localCopy.switcher.createProject}
            to={createProjectPath}
            tone="secondary"
            size="md"
            icon="start"
          />
        }
      >
        {localCopy.switcher.noProject}
      </StateMessage>
    );
  if (rows === "signed-out")
    return (
      <StateMessage
        icon="branch"
        action={
          <Action
            instance="local-switcher-sign-in"
            label={localCopy.signIn}
            to="product/account/sign-in/mac-app"
            tone="secondary"
            size="md"
            icon="external"
          />
        }
      >
        {localCopy.switcher.signedOut}
      </StateMessage>
    );
  return (
    <StateMessage
      title={localCopy.switcher.offline}
      error
      action={
        <Action
          instance="local-switcher-retry"
          label={localCopy.host.retry}
          to={switcherPath}
          tone="secondary"
          size="md"
          icon="retry"
        />
      }
    />
  );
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
