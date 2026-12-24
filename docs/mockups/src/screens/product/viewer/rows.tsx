import type { ReactNode } from "react";

import type { AgentBranchRef } from "../../../fixtures/agent-session";
import type { PublicationRef } from "../../../fixtures/publications";
import { TextBar } from "../placeholders";

import { PanelList } from "./panel-rows";
import type { PanelRow } from "./panel-rows";

/**
 * One row of a group: a reference with its publication, or an agent branch
 * with its sandbox, which the Branches group lists among the other branches.
 */
type ListedRef = PublicationRef | AgentBranchRef;

/** Where a group's rows lead, which only the loaded group knows. */
interface RefDestinations {
  refs: readonly ListedRef[];
  /** Where a reference with a ready publication opens. */
  destination: string;
  /**
   * Where a reference with nothing ready opens: its view sandbox, which a
   * member's stage starts.
   */
  unpublished: string;
  /** Where an agent branch's row leads: the drawing of the branch's address. */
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
 * What a row's detail line says: the short SHA of the reference's newest
 * publication or build, after a pull request's author. An agent branch's row
 * has no detail line, because the branch list gives no head, and a reference
 * with no publication and no build has no SHA to show.
 */
function rowDetail(ref: ListedRef): string | undefined {
  if ("agent" in ref) return undefined;
  const parts = [ref.author, ref.sha].filter((part) => part !== undefined);
  return parts.length === 0 ? undefined : parts.join(" · ");
}

/** Where a row that is not the reader's own leads. */
function rowDestination(
  ref: ListedRef,
  { destination, unpublished, agent }: RefDestinations,
): string {
  if ("agent" in ref) {
    if (agent === undefined)
      throw new Error("The agent branch " + ref.name + " has no drawing.");
    return agent;
  }
  return ref.ready ? destination : unpublished;
}

/**
 * A group of publication rows under its label. A branch reads in mono, as a
 * reference does, and a pull request keeps its number and title in sans.
 *
 * Every reference is somewhere the reader can go, because the address of a
 * branch or pull request resolves whether or not it has a ready publication.
 * A row names no state and no time: it has no status dot, and its detail line
 * holds the short SHA. Every row opens its reference's address: a reference
 * with a ready publication opens it, even while a build publishes a newer
 * push, and a reference with none opens its view sandbox. An agent branch's
 * row opens the branch's address and has no detail line. The reference the
 * reader is on is where they already are, so its row says Current and is no
 * link.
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
  return props.refs.map((ref) => {
    const detail = rowDetail(ref);
    return {
      id: ref.id,
      title: ref.name,
      form: props.kind === "branch" ? "reference" : "pullRequest",
      ...(detail === undefined ? {} : { detail }),
      active: ref.name === props.active,
      ...(ref.name === props.current
        ? { current: true, mark: "Current" }
        : { to: rowDestination(ref, props) }),
    };
  });
}
