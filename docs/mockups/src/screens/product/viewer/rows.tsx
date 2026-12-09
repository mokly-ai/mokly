import type { ReactNode } from "react";

import { agentCopy } from "../../../fixtures/agent-copy";
import { sandboxTones } from "../../../fixtures/agent-session";
import type { AgentBranchRef } from "../../../fixtures/agent-session";
import type { BuildName } from "../../../fixtures/builds";
import type { PublicationRef } from "../../../fixtures/publications";
import { publicationTones } from "../../../fixtures/publications";
import { TextBar } from "../placeholders";

import { PanelList } from "./panel-rows";
import type { PanelRow } from "./panel-rows";

/**
 * The drawing of each failed build a failed row opens. That build's
 * own address shows it, while the reference's stage may show another card
 * instead: a closed or fork pull request's, or the Team card.
 */
const failedBuildDrawings: Partial<Record<BuildName, string>> = {
  lockfile: "product/viewer/standalone/build/lockfile",
};

/**
 * Where a row with nothing ready whose newest attempt failed leads: a failed
 * publication's own details, or the failed build's.
 */
function failedDetails(ref: PublicationRef): string {
  if (ref.build === undefined) return "product/viewer/standalone/failed";
  const drawing = failedBuildDrawings[ref.build];
  if (drawing === undefined)
    throw new Error("The failed build " + ref.build + " has no drawing.");
  return drawing;
}

/**
 * One row of a group: a reference with its publication, or an agent branch
 * with its sandbox, which the Branches group lists among the other branches.
 */
type ListedRef = PublicationRef | AgentBranchRef;

/** Where a group's rows lead, which only the loaded group knows. */
interface RefDestinations {
  refs: readonly ListedRef[];
  destination: string;
  /** Where a reference with nothing ready opens while its first build runs. */
  building: string;
  /** Where a reference with nothing ready opens; its address resolves too. */
  unpublished: string;
  /** Where an agent branch opens: its sessions on the Agent tab. */
  agent?: string;
  /** The reference the reader is on, whose row says Current. */
  current?: string;
  /**
   * The reference that the search's keys are on, whose row draws the row
   * focus, as the Current row does while the app's search has the focus.
   */
  active?: string;
}

/**
 * What a row says: a reference's publication, or what an agent branch's
 * sandbox gives the stage, in the pill's words and with the pill's tone,
 * with the short SHA of the publication on the stage while it is paused. A
 * reference with no commit yet has no SHA to show.
 */
function rowFacts(ref: ListedRef) {
  const facts =
    "sandbox" in ref
      ? {
          detail: agentCopy.states[ref.sandbox],
          status: sandboxTones[ref.sandbox],
        }
      : { detail: ref.detail, status: publicationTones[ref.state] };
  return { ...facts, ...(ref.sha === undefined ? {} : { sha: ref.sha }) };
}

/** Where a row that is not the reader's own leads. */
function rowDestination(
  ref: ListedRef,
  { destination, building, unpublished, agent }: RefDestinations,
): string {
  if ("sandbox" in ref) {
    if (agent === undefined)
      throw new Error("The agent branch " + ref.name + " has no drawing.");
    return agent;
  }
  if (ref.ready) return destination;
  if (ref.state === "failed") return failedDetails(ref);
  return ref.state === "publishing" ? building : unpublished;
}

/**
 * A group of publication rows under its label. A branch reads in mono, as a
 * reference does, and a pull request keeps its number and title in sans.
 *
 * Every reference is somewhere the reader can go, because the address of a
 * branch or pull request resolves whether or not it has a ready publication.
 * An agent branch's row says what its sandbox gives the stage, Live,
 * Starting or Paused, as the pill does, and opens the branch's sessions.
 * A reference with one opens it, even while a build publishes a newer push; a
 * reference with none opens the stage that shows its running build or offers
 * to publish it. Two lead somewhere else. The reference the reader is on is
 * where they already are, so its row says Current and is no link. A reference
 * with nothing ready whose newest attempt failed opens that attempt's own
 * details, because there is no catalogue behind it to open instead: a failed
 * publication opens its own details, and a failed build opens that build.
 *
 * While the switcher's read runs, `waiting` is the label's width in its own
 * type, as a CSS length: only a group with references shows its label, so the
 * label is a bar, and one placeholder row stands for the references.
 */
export function RefGroup(
  props: {
    label: string;
    kind: "branch" | "pullRequest";
    children?: ReactNode;
  } & (RefDestinations | { waiting: string }),
) {
  const waits = "waiting" in props;
  return (
    <section className="fo-ref-group">
      {waits ? (
        <span className="fo-group-label" aria-hidden="true">
          <TextBar width={props.waiting} />
        </span>
      ) : (
        <span className="fo-group-label">{props.label}</span>
      )}
      <PanelList
        label={props.label}
        rows={
          waits
            ? [
                {
                  id: "waiting",
                  title: "",
                  detail: "",
                  status: "neutral",
                  sha: "",
                  waiting: true,
                },
              ]
            : refRows(props)
        }
      />
      {props.children}
    </section>
  );
}

/**
 * Each reference's row, with where it leads. The row of the reference the
 * reader is on says Current and leads nowhere.
 */
function refRows(
  props: RefDestinations & { kind: "branch" | "pullRequest" },
): PanelRow[] {
  return props.refs.map((ref) => ({
    id: ref.id,
    title: ref.name,
    form: props.kind === "branch" ? "reference" : "pullRequest",
    ...rowFacts(ref),
    active: ref.name === props.active,
    ...(ref.name === props.current
      ? { current: true, mark: "Current" }
      : { to: rowDestination(ref, props) }),
  }));
}
