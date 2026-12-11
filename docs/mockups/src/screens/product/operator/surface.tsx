import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import { MockLink } from "@mokly/mokly";

import { sample } from "../../../fixtures/product";
import { RecordMark } from "../dashboard/record-cells";
import { FullPage } from "../full-page";
import type { PageLink } from "../full-page";
import { Icon } from "../icons";
import type { IconName } from "../icons";

/** The operator section's three parts, in the order its rail lists them. */
export const operatorPanes = [
  { id: "overview", title: "Overview", icon: "workspaces" },
  { id: "users", title: "Users", icon: "members" },
  { id: "workspaces", title: "Workspaces", icon: "workspace" },
] as const satisfies readonly {
  id: string;
  title: string;
  icon: IconName;
}[];

export type OperatorPaneId = (typeof operatorPanes)[number]["id"];

/** The catalogue entry that draws one part's canonical screen. */
export function operatorPath(id: OperatorPaneId): string {
  return "product/operator/" + id;
}

/**
 * The way back to the product: `/dashboard`, which opens the reader's last
 * project, drawn here as the viewer it opens.
 */
const home: PageLink = {
  to: "product/viewer/standalone",
  label: "Back to Mokly",
};

/**
 * The rail: the section's label over its three parts, with the current part
 * marked.
 */
function Rail({ current }: { current: OperatorPaneId }) {
  return (
    <nav className="fo-nav-group" aria-label="Operator sections">
      <span className="fo-group-label">Operator</span>
      <div className="fo-nav">
        {operatorPanes.map((pane) => (
          <MockLink
            key={pane.id}
            className="fo-nav-item"
            to={operatorPath(pane.id)}
            aria-current={current === pane.id ? "page" : undefined}
          >
            <span className="fo-nav-icon">
              <Icon name={pane.icon} />
            </span>
            <span className="fo-nav-label">{pane.title}</span>
          </MockLink>
        ))}
      </div>
    </nav>
  );
}

/** Who is signed in, at the rail's foot: the operator's avatar and address. */
function SignedIn() {
  return (
    <span className="fo-record fo-page-reader">
      <span className="fo-page-reader-mark">
        <RecordMark
          kind="person"
          text={sample.viewer.name}
          size={28}
          instance="operator-reader"
        />
      </span>
      <span className="fo-record-copy">
        <span className="fo-record-detail">Signed in as</span>
        <span className="fo-record-title">{sample.viewer.email}</span>
      </span>
    </span>
  );
}

/**
 * The operator section as a Full page: the bar with the wordmark, Operator
 * and Back to Mokly, the rail and the content on a pointer viewport, and one
 * column under a bar with the way back on a phone. The section reads every
 * tenant's records, so it takes the window's width for its tables.
 */
export function OperatorSurface({
  pane,
  viewport,
  title,
  lede,
  screen,
  back,
  children,
}: {
  pane: OperatorPaneId;
  viewport: Viewport;
  /** The page's heading; a record's page draws its own header instead. */
  title?: string;
  /** A muted line under the title. */
  lede?: ReactNode;
  /** The catalogue entry this drawing is. */
  screen: string;
  /** Where a phone's bar goes back to; the overview goes back to Mokly. */
  back?: PageLink;
  children: ReactNode;
}) {
  return (
    <FullPage
      viewport={viewport}
      screen={screen}
      section="Operator"
      home={home}
      {...(back === undefined ? {} : { back })}
      rail={<Rail current={pane} />}
      railFoot={<SignedIn />}
      {...(title === undefined ? {} : { title })}
      {...(lede === undefined ? {} : { lede })}
    >
      {children}
    </FullPage>
  );
}
