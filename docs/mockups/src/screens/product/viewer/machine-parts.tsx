import type { ReactNode } from "react";

import { MockLink } from "@mokly/mokly";
import type { Viewport } from "@mokly/mokly";
import { AgentTab } from "@mokly/ui/agent-tab";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";

import "../../../../styles/product/agents-machine.css";
import { staticNoop } from "../../../components/static-controls";
import { agentCopy } from "../../../fixtures/agent-copy";
import { machineCopy } from "../../../fixtures/member-machine";
import { sample } from "../../../fixtures/product";
import { currentScreen } from "../../../fixtures/viewer-catalogue";
import { AgentGlyph } from "../agent-icons";

import type { AccountLabel } from "./account-trigger";
import { agentPath } from "./agent-tabs";
import { closedSheet, RightPanel } from "./published-panel";
import type { PublishedSubject } from "./published-slots";
import type { AgentAccess } from "./published-viewer";
import { ViewerScreen } from "./screen";

/**
 * The parts that the three drawings of the machine-place review share: the
 * stage's tags, the Agent tab and the page; `machine-head.tsx` draws the
 * tab's head.
 * The review asks where a member's connected machine shows in the viewer.
 */

/** The folder of the review's drawings. */
export const machinePlacePath = agentPath + "/machine-place";

/** The machine's label after Live in the stage's tag row. */
export function MachineTag({ label }: { label: string }) {
  return (
    <span className="fo-machine-tag">
      <AgentGlyph name="machine" size={12} />
      {label}
    </span>
  );
}

/**
 * Option A's choice of the stage's source: the branch's sandbox or the
 * machine, each a link to the drawing of that choice, the chosen one marked
 * as current.
 */
export function SourceChoice({
  machine,
  chosen,
  to,
}: {
  machine: string;
  chosen: "sandbox" | "machine";
  to: { sandbox: string; machine: string };
}) {
  const option = (key: "sandbox" | "machine", label: string) => (
    <MockLink
      className="fo-source-option"
      to={to[key]}
      aria-current={chosen === key ? "true" : undefined}
    >
      {label}
    </MockLink>
  );
  return (
    <span className="fo-source-choice">
      <span className="fo-source-label">{machineCopy.source}</span>
      <span className="fo-source-options">
        {option("sandbox", machineCopy.sandbox)}
        {option("machine", machine)}
      </span>
    </span>
  );
}

/** The stage's tags side by side in its tag row. */
export function StageTags({ children }: { children: ReactNode }) {
  return <span className="fo-machine-tags">{children}</span>;
}

/** The phone's sheet on the Agent tab, open at its compact height. */
const openSheet: FloatingPanelSheet = {
  expanded: false,
  onClose: staticNoop,
  onExpandedChange: staticNoop,
  open: true,
};

/**
 * The Agent tab in the right panel, as `AgentPanel` draws it, with any foot
 * under the log: the reader's composer or the line that takes its place.
 */
export function MachinePanel({
  viewport,
  head,
  foot,
  children,
}: {
  viewport: Viewport;
  head: ReactNode;
  foot: ReactNode;
  children: ReactNode;
}) {
  return (
    <RightPanel
      changes={currentScreen.changed}
      shown="agent"
      sheet={viewport === "mobile" ? openSheet : closedSheet}
    >
      <AgentTab head={head} foot={foot}>
        {children}
      </AgentTab>
    </RightPanel>
  );
}

/**
 * The ready viewer with its right panel on the Agent tab: the pill names
 * `subject`, and `tag` stands in the stage's tag row.
 */
export function MachinePage({
  viewport,
  screen,
  subject,
  tag,
  panel,
  account,
  access = "start",
}: {
  viewport: Viewport;
  screen: string;
  subject: PublishedSubject;
  tag: ReactNode;
  panel: ReactNode;
  account?: AccountLabel;
  access?: AgentAccess;
}) {
  return (
    <ViewerScreen
      id="product/viewer/standalone"
      state="default"
      screen={screen}
      viewport={viewport}
      project={sample.project}
      {...(account === undefined ? {} : { account })}
      heading={sample.project + " · " + subject.label}
      published
      publishedSubject={subject}
      access={access}
      agent={{ panel, edited: false, tag }}
    />
  );
}

/** What the pill says of live screens. */
export function liveSubject(
  label: string,
  kind: PublishedSubject["kind"],
): PublishedSubject {
  return {
    label,
    kind,
    meta: { state: "live", detail: agentCopy.states.live },
  };
}

/**
 * The review's note below a drawing, outside the screen: what the option
 * says, and links to the other drawings of the review.
 */
export function OptionCaption({
  children,
  links,
}: {
  children: ReactNode;
  links: readonly { to: string; label: string }[];
}) {
  return (
    <aside
      className="catalogue-links fo-machine-caption"
      aria-label="Review note"
    >
      <p>{children}</p>
      {links.map((link) => (
        <MockLink key={link.to} to={link.to}>
          {link.label}
        </MockLink>
      ))}
    </aside>
  );
}
