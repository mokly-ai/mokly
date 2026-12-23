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
import { commentCopy } from "../../../fixtures/comment-copy";
import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";
import { useMockupRenderContext } from "../../../render-context";
import { AgentGlyph } from "../agent-icons";
import { CommentGlyph } from "../comment-icons";

import { defaultReader, signedOut } from "./account-trigger";
import type { DrawnAccount } from "./account-trigger";
import { ChangesCheck } from "./check-panel";
import type { BarPresence } from "./presence-person";
import type { ScreenFrame } from "./published-frames";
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
import type { SampleSelection } from "./sample-screen";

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
 * Agent tab, and what the stage shows under it: `edited` frames and `cover`
 * over the preview pane, such as the note over the start branch's screens
 * while a sandbox starts.
 */
export interface AgentTab {
  panel: ReactNode;
  edited?: boolean;
  /** The part of the first frame that the reader selected. */
  selected?: SampleSelection;
  cover?: ReactNode;
}

/**
 * What a comments drawing adds to the ready viewer: the right panel on the
 * cloud's Comments tab, the pins in the `markers` slot, which show while
 * the tab is current, also with a phone's sheet closed, the canvas's view,
 * the frames that the stage shows, and, while a pick runs, its prompt in
 * the bar's centre in place of the publication pill. A drawing without it
 * draws no pin.
 */
export interface CommentsView {
  panel: ReactNode;
  markers: readonly MarkerRecord[];
  view: CanvasView;
  frames: readonly ScreenFrame[];
  /** While a pick runs: the drawing that its Cancel leads to. */
  pickCancelTo?: string;
}

const defaultSubject: PublishedSubject = {
  label: publication.branch,
  meta: { sha: publication.sha },
  kind: "branch",
};

/** The Agent tab as the dock names it while it is the current tab. */
const agentDockTab: CanvasDockHostTab = {
  icon: <AgentGlyph name="agent" size={19} />,
  label: agentCopy.tab,
};

/** The Comments tab as the dock names it while it is the current tab. */
const commentsDockTab: CanvasDockHostTab = {
  icon: <CommentGlyph name="comment" size={19} />,
  label: commentCopy.title,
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
 * `topBarEnd` at its end, the catalogue navigation with its closed search,
 * which floats over the canvas, the workspace with the sample screen in the phone and browser
 * frames, and the compact layout's dock, which the layout draws over the
 * canvas's bottom, as the app's layout does.
 * Every part draws its controls as pictures or native controls, so the
 * drawing runs no script, and the layout states the document's scheme as its
 * appearance. The top bar takes no end control, because the cloud's bar has
 * no theme toggle.
 *
 * A branch's drawing opens the right panel on Browse, as a full page load
 * does, and its dock names Browse. A pull request's drawing opens the right
 * panel on Changes, whose tab holds the cloud's Mokly check in the
 * `changesStart` slot, as the app fills it, and its dock names Changes. A
 * phone keeps the catalogue's and the panel's sheets closed, as every drawing
 * does.
 *
 * `access` says what the reader has of the agents panel: New branch's +
 * joined to the pill, and the cloud's Agent tab after Browse, Inspect,
 * Changes and Comments in the right panel, the panel's last host tab.
 * `agent` opens the panel on that tab: the right panel over the canvas's
 * edge on desktop, at the width that every tab shares, and its sheet on a
 * phone, whose dock then names the Agent tab with its glyph. The stage then
 * shows what the tab's branch gives it. A reader who is not signed in has
 * neither the + nor these two tabs.
 *
 * `commentsTab` gives a member the Comments tab before Agent; by default a
 * reader with the Agent tab has it. `comments` opens the panel on that tab
 * and draws its pins, its view, its frames and the pick's prompt. The bar
 * draws no control of comments, and the side panel stays empty.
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
  access = account === signedOut ? "none" : "start",
  agent,
  comments,
  commentsTab = access !== "none",
}: {
  viewport: "mobile" | "desktop";
  subject?: PublishedSubject;
  account?: DrawnAccount;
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
  /** The Comments tab, its pins, the canvas's view and the pick. */
  comments?: CommentsView;
  /** Whether the reader has the Comments tab: a reader with member access. */
  commentsTab?: boolean;
}) {
  const { colorScheme } = useMockupRenderContext();
  const tab = subject.check ? "changes" : "browse";
  const hostTab =
    agent !== undefined
      ? agentDockTab
      : comments !== undefined
        ? commentsDockTab
        : undefined;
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
            tab={hostTab ?? shownTab(tab)}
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
              overlay={agent?.cover}
              tab={tab}
              {...(subject.check
                ? { changesStart: <ChangesCheck pull={subject.check} /> }
                : {})}
              commentsTab={commentsTab}
              agentTab={access !== "none"}
              {...(comments === undefined
                ? {}
                : {
                    hostPanel: comments.panel,
                    view: comments.view,
                    frames: comments.frames,
                  })}
              {...(agent === undefined
                ? {}
                : {
                    hostPanel: agent.panel,
                    edited: agent.edited ?? false,
                    selected: agent.selected,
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
            search={{ id: ids.search, open: false }}
            sections={catalogueSections(view)}
            status={catalogueStatus}
            width={248}
          />
        }
        slots={{
          topBarStart: (
            <PublishedSlotStart
              viewport={viewport}
              workspace={workspace}
              project={project}
              signedIn={account !== signedOut}
            />
          ),
          topBarCenter: (
            <PublishedSlotCenter
              viewport={viewport}
              subject={subject}
              {...(presence === undefined ? {} : { presence })}
              newBranch={access === "start"}
              {...(comments?.pickCancelTo === undefined
                ? {}
                : { pickCancelTo: comments.pickCancelTo })}
            />
          ),
          topBarEnd: (
            <PublishedSlotEnd
              viewport={viewport}
              account={account}
              layered={layered || hostTab !== undefined}
              {...(presence === undefined ? {} : { presence })}
              picking={comments?.pickCancelTo !== undefined}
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
          />
        )}
      />
    </div>
  );
}
