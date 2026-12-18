import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";
import { MacWindowControls, macWindowClass } from "../mac-window";

import type { AccountLabel } from "./account-trigger";
import { ViewerChrome } from "./chrome";
import type { BarPresence } from "./presence-person";
import type { PublishedSubject } from "./published-slots";
import type { AgentAccess, AgentTab, CommentsView } from "./published-viewer";

/**
 * Whether a page takes the published path, from its state and the stage body
 * that its fallback path draws. Only the `default` state with an `undefined`
 * body takes it. Any other body, also `false`, takes the fallback path.
 */
export function isPublishedPath(state: ScreenState, body: ReactNode): boolean {
  return state === "default" && body === undefined;
}

/**
 * The two forms of a viewer entry. The published form draws the ready viewer,
 * whose own slots name the publication, so it takes the subject, the view
 * and the people in the bar of that viewer, and refuses a `publication` and a
 * stage body. The fallback form draws the
 * cloud's bar, which shows the `publication` that it requires, above the stage
 * body, and refuses the ready viewer's props. While the route reads the
 * project, the fallback form takes that read as `waiting` in place of the
 * heading and the stage body.
 */
type ViewerScreenProps = {
  id: string;
  state: ScreenState;
  viewport: Viewport;
  /** Who the bar calls the reader, when it is not Cal. */
  account?: AccountLabel;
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
      /** The comments panel beside the stage, with its pins. */
      comments?: CommentsView;
      publication?: never;
      children?: never;
      waiting?: never;
    }
  | ({
      published?: false;
      publication: ReactNode;
      publishedSubject?: never;
      view?: never;
      presence?: never;
      access?: never;
      agent?: never;
      comments?: never;
    } & (
      | { heading: string; children?: ReactNode; waiting?: never }
      /**
       * The project read the route still runs. The whole frame waits for it,
       * and the heading names it, because the heading's own text, the
       * project, is the read's to give. The frame draws the stage's waiting
       * card itself.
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
  comments,
  publication,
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
          {...(comments === undefined ? {} : { comments })}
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
          >
            {children}
          </ViewerChrome>
        </main>
      )}
      {macApp && <MacWindowControls />}
    </div>
  );
}
