import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import type { CloudState } from "../../../fixtures/cloud-machine";
import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";
import { MacWindowControls, macWindowClass } from "../mac-window";

import type { DrawnAccount } from "./account-trigger";
import { ViewerChrome } from "./chrome";
import type { BarPresence } from "./presence-person";
import type { PublishedSubject } from "./published-slots";
import type {
  AgentAccess,
  AgentTab,
  CommentsView,
  ThreadsView,
  InspectTab,
} from "./published-viewer-types";

/**
 * Whether a page takes the published path: only the `default` state with an
 * `undefined` stage body does. Any other body, also `false`, takes the fallback.
 */
export function isPublishedPath(state: ScreenState, body: ReactNode): boolean {
  return state === "default" && body === undefined;
}

/**
 * The two forms of a viewer entry. The published form draws the ready viewer,
 * whose own slots name the publication: it takes the subject, the view, the
 * people in its bar, and refuses a
 * `publication` and a stage body. The fallback form draws the cloud's bar,
 * which shows the `publication` that it requires, above the stage body. While
 * the route reads the project, it takes that read as `waiting` instead.
 */
type ViewerScreenProps = {
  id: string;
  state: ScreenState;
  viewport: Viewport;
  /** Who the bar calls the reader, or nobody signed in, when it is not Cal. */
  account?: DrawnAccount;
  workspace?: string;
  project?: string;
  /** An entry drawing one of the stage's own situations names itself. */
  screen?: string;
  /** Whether the page draws the Mac app window around the viewer. */
  macApp?: boolean;
} & (
  | {
      published: true;
      heading: string;
      publishedSubject?: PublishedSubject;
      view?: "all" | "changes";
      /** The people who have the project open, which the bar shows. */
      presence?: BarPresence;
      /** What the reader has of the agents panel, which is all by default. */
      access?: AgentAccess;
      /** The agents panel open on its tab of the right panel. */
      agent?: AgentTab;
      /** The right panel on Inspect, with a part selected. */
      inspect?: InspectTab;
      /** The right panel on the Comments tab, with its pins. */
      comments?: CommentsView;
      /** Whether the reader has the Comments tab, a reader with member access. */
      commentsTab?: boolean;
      /** The Threads panel above the catalogue. */
      threads?: ThreadsView;
      /** The view that the address names, such as `desktop-light`. */
      addressedView?: string;
      publication?: never;
      rail?: never;
      cloud?: never;
      children?: never;
      waiting?: never;
    }
  | ({
      published?: false;
      publication: ReactNode;
      /** The Threads panel beside a stage with no catalogue. */
      rail?: ReactNode;
      /** What the cloud machine behind the reference does, where it has one. */
      cloud?: CloudState;
      publishedSubject?: never;
      view?: never;
      presence?: never;
      access?: never;
      agent?: never;
      inspect?: never;
      comments?: never;
      commentsTab?: never;
      threads?: never;
      addressedView?: never;
    } & (
      | { heading: string; children?: ReactNode; waiting?: never }
      /**
       * The project read the route still runs: the whole frame waits for it,
       * the heading names it, and the frame draws the stage's waiting card.
       */
      | { waiting: string; heading?: never; children?: never }
    ))
);

/**
 * A viewer entry: the chrome and the stage are the page, so the whole hosted
 * viewer is the document's main landmark and the top bar carries its heading.
 * The caller chooses the form, and a page chooses it with `isPublishedPath`.
 */
export function ViewerScreen({
  id,
  state,
  viewport,
  heading,
  account,
  workspace,
  project,
  screen,
  macApp = false,
  published,
  publishedSubject,
  view,
  presence,
  access,
  agent,
  inspect,
  comments,
  commentsTab,
  threads,
  addressedView,
  publication,
  rail,
  cloud,
  waiting,
  children,
}: ViewerScreenProps) {
  return (
    <div
      className={
        "folio-root fo-viewer-screen" + (macApp ? " " + macWindowClass : "")
      }
      data-mkc-screen={screen ?? stateScreenPath(id, state)}
    >
      {!published && (
        <a className="skip-link" href="#main">
          Skip to content
        </a>
      )}
      {published ? (
        <ViewerChrome
          viewport={viewport}
          heading={heading}
          account={account}
          workspace={workspace}
          project={project}
          published
          publishedSubject={publishedSubject}
          view={view}
          {...(presence === undefined ? {} : { presence })}
          {...(access === undefined ? {} : { access })}
          {...(agent === undefined ? {} : { agent })}
          {...(inspect === undefined ? {} : { inspect })}
          {...(comments === undefined ? {} : { comments })}
          {...(commentsTab === undefined ? {} : { commentsTab })}
          {...(threads === undefined ? {} : { threads })}
          {...(addressedView === undefined ? {} : { addressedView })}
        />
      ) : (
        <main id="main" className="fo-viewer-main">
          <ViewerChrome
            viewport={viewport}
            heading={heading}
            publication={publication}
            account={account}
            workspace={workspace}
            project={project}
            waiting={waiting}
            rail={rail}
            {...(cloud === undefined ? {} : { cloud })}
          >
            {children}
          </ViewerChrome>
        </main>
      )}
      {macApp && <MacWindowControls />}
    </div>
  );
}
