import type { ReactNode } from "react";

import { CanvasDock } from "@mokly/ui/canvas-dock";
import type { CanvasDockHostTab } from "@mokly/ui/canvas-dock";
import type { CanvasView } from "@mokly/ui/canvas-stage";
import { CatalogueNavigation } from "@mokly/ui/catalogue-navigation";
import { EmbeddedLayout, MarkerLayer } from "@mokly/ui/embedded-layout";
import type { MarkerRecord } from "@mokly/ui/embedded-layout";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";
import { MainRegion } from "@mokly/ui/shell-layout";
import { TopBar } from "@mokly/ui/top-bar";
import "@mokly/ui/styles.css";

import "../../../../styles/product/viewer-depiction.css";
import { staticNoop } from "../../../components/static-controls";
import { agentCopy } from "../../../fixtures/agent-copy";
import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";
import { useMockupRenderContext } from "../../../render-context";
import { AgentGlyph } from "../agent-icons";

import { defaultReader } from "./account-trigger";
import type { AccountLabel } from "./account-trigger";
import { ChangesCheck } from "./check-panel";
import { commentsWidth } from "./comments-places";
import type { BarPresence } from "./presence-person";
import {
  catalogueFilter,
  catalogueSections,
  catalogueStatus,
} from "./published-navigation";
import type { CatalogueView } from "./published-navigation";
import {
  PublishedSlotCenter,
  PublishedSlotEnd,
  PublishedSlotStart,
} from "./published-slots";
import type { PublishedSubject } from "./published-slots";
import { PublishedWorkspace, shownTab } from "./published-workspace";

/**
 * The catalogue's sheet of the compact layout, which every drawing leaves
 * closed: a phone shows the canvas with its dock, and a wide canvas shows the
 * floating catalogue whatever its sheet's state is.
 */
const closedCatalogue: FloatingPanelSheet = {
  expanded: false,
  onClose: staticNoop,
  onExpandedChange: staticNoop,
  open: false,
};

/**
 * What the reader's bar and right panel offer of the agents panel: New
 * branch's + and the Agent tab for a reader who can start a branch, the
 * Agent tab alone for a reviewer or on a private project on Free, and
 * neither for a reader with no connected GitHub account or on a project that
 * Mokly cannot push to.
 */
export type AgentAccess = "start" | "read" | "none";

/**
 * The agents panel that a drawing opens: the right panel on the cloud's
 * Agent tab, and what the stage shows under it: `edited` frames, `tag` in
 * the stage's tag row, such as Live, and `cover` over the preview pane, such
 * as the note over the start branch's screens while a sandbox starts.
 */
export interface AgentTab {
  panel: ReactNode;
  edited?: boolean;
  tag?: ReactNode;
  cover?: ReactNode;
}

/**
 * What a comments drawing adds to the ready viewer: the comments panel in
 * the `sidePanel` slot while it shows, at 320px beside a desktop canvas,
 * and over the body from a slot of no width on a phone, the pins in the
 * `markers` slot, the
 * canvas's view, and the pick's prompt over the stage. A drawing without it
 * leaves the slot and the markers empty, as every drawing with the comments
 * closed does.
 */
export interface CommentsView {
  panel?: ReactNode;
  markers?: readonly MarkerRecord[];
  view?: CanvasView;
  prompt?: ReactNode;
}

const defaultSubject: PublishedSubject = {
  label: publication.branch,
  meta: { state: "ready", detail: "Ready", sha: publication.sha },
  kind: "branch",
};

/**
 * The Agent tab as the compact layout's dock names it while the tab is the
 * right panel's current tab: the panel's host tab, with the agent glyph.
 */
const agentDockTab: CanvasDockHostTab = {
  icon: <AgentGlyph name="agent" size={19} />,
  label: agentCopy.tab,
};

/** The ids of the one embedded viewer a drawing holds, unique in its document. */
const ids = {
  main: "mkc-viewer-main",
  navigation: "mkc-viewer-nav",
  search: "mkc-viewer-search",
  status: "mkc-viewer-status",
} as const;

/**
 * The ready publication as a static depiction composed of `@mokly/ui` parts:
 * the embedded layout with the cloud controls in the package top bar's three
 * host slots, `topBarStart` after its mark, `topBarCenter` in its middle and
 * `topBarEnd` after its search, the catalogue navigation, which floats over
 * the canvas, the workspace with the sample screen in the phone and browser
 * frames, and the compact layout's dock, which the layout draws over the
 * canvas's bottom, as the app's layout does.
 * Every part draws its controls as pictures or native controls, so the
 * drawing runs no script, and the layout states the document's scheme as its
 * appearance. The top bar takes no end control, because the cloud's bar has
 * no theme toggle, and its search field ends with the package's `⌘K` hint.
 * A phone's bar draws the search's toggle in place of the field.
 *
 * A branch's drawing opens the right panel on Browse, as a full page load
 * does, and its dock names Browse. A pull request's drawing opens the right
 * panel on Changes, whose tab holds the cloud's Mokly check in the
 * `changesStart` slot, as the app fills it, and its dock names Changes. A
 * phone keeps the catalogue's and the panel's sheets closed, as every drawing
 * does.
 *
 * `access` says what the reader has of the agents panel: New branch's +
 * joined to the pill, and the cloud's Agent tab after Browse, Inspect and
 * Changes in the right panel, the panel's host tab. `agent` opens the panel
 * on that tab: the right panel over the canvas's edge on desktop, at the
 * width that every tab shares, and its sheet on a phone, whose dock then
 * names the Agent tab with
 * its glyph. The stage then shows what the tab's branch gives it.
 *
 * Every drawing draws the Comments control in the bar, pressed while
 * `comments` shows the panel. `comments` fills the `sidePanel` slot and the
 * `markers` slot, keeps the canvas's view and covers the stage with the
 * pick's prompt.
 */
export function PublishedViewer({
  viewport,
  subject = defaultSubject,
  account = defaultReader,
  workspace = sample.workspace,
  project = sample.project,
  view = "all",
  layered = false,
  presence,
  access = "start",
  agent,
  comments,
}: {
  viewport: "mobile" | "desktop";
  subject?: PublishedSubject;
  account?: AccountLabel;
  workspace?: string;
  project?: string;
  view?: CatalogueView;
  /** Whether a panel or a sheet is open over the viewer. */
  layered?: boolean;
  /** The people who have the project open, which the bar's end shows. */
  presence?: BarPresence;
  access?: AgentAccess;
  /** The open agents panel on its tab, and the stage under it. */
  agent?: AgentTab;
  /** The comments panel, its pins, the canvas's view and the pick. */
  comments?: CommentsView;
}) {
  const { colorScheme } = useMockupRenderContext();
  const tab = subject.check ? "changes" : "browse";
  const panel = comments?.panel;
  return (
    <div className="fo-published-viewer">
      <EmbeddedLayout
        announcement=""
        catalogueSheet={closedCatalogue}
        colorScheme={colorScheme}
        dock={
          <CanvasDock
            interactive={false}
            onCatalogue={staticNoop}
            onFit={staticNoop}
            onTab={staticNoop}
            tab={agent === undefined ? shownTab(tab) : agentDockTab}
          />
        }
        drawerOpen={false}
        emptyStateShown={false}
        interactive={false}
        main={
          <MainRegion id={ids.main}>
            <PublishedWorkspace
              viewport={viewport}
              colorScheme={colorScheme}
              overlay={agent?.cover ?? comments?.prompt}
              tab={tab}
              {...(subject.check
                ? { changesStart: <ChangesCheck pull={subject.check} /> }
                : {})}
              agentTab={access !== "none"}
              {...(comments?.view === undefined ? {} : { view: comments.view })}
              {...(agent === undefined
                ? {}
                : {
                    agentPanel: agent.panel,
                    edited: agent.edited ?? false,
                    tag: agent.tag,
                  })}
            />
          </MainRegion>
        }
        mainHref={"#" + ids.main}
        markerLayer={<MarkerLayer markers={comments?.markers ?? []} />}
        navigation={
          <CatalogueNavigation
            busy={false}
            filter={catalogueFilter(view)}
            id={ids.navigation}
            interactive={false}
            maximumWidth={480}
            operable={false}
            resizable={false}
            sections={catalogueSections(view)}
            status={catalogueStatus}
            width={248}
          />
        }
        slots={{
          ...(panel === undefined
            ? {}
            : {
                sidePanel: {
                  content: panel,
                  // A phone has no room beside the stage, so its slot takes
                  // none, and the panel lies over the body under the bar.
                  width: viewport === "mobile" ? 0 : commentsWidth,
                },
              }),
          topBarStart: (
            <PublishedSlotStart
              viewport={viewport}
              workspace={workspace}
              project={project}
            />
          ),
          topBarCenter: (
            <PublishedSlotCenter
              viewport={viewport}
              subject={subject}
              {...(presence === undefined ? {} : { presence })}
              newBranch={access === "start"}
            />
          ),
          topBarEnd: (
            <PublishedSlotEnd
              viewport={viewport}
              account={account}
              layered={layered || agent !== undefined || panel !== undefined}
              {...(presence === undefined ? {} : { presence })}
              comments={panel !== undefined}
            />
          ),
        }}
        statusId={ids.status}
        theme={colorScheme}
        topBar={(host) => (
          <TopBar
            drawerOpen={false}
            host={host}
            interactive={false}
            navigationId={ids.navigation}
            searchId={ids.search}
          />
        )}
      />
    </div>
  );
}
