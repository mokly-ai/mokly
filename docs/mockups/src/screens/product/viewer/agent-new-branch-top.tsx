import { OptionsList } from "../../../entries/design/options-list.mockup";
import { newBranchCopy } from "../../../fixtures/agent-copy";
import { agentBranch, startBranches } from "../../../fixtures/agent-session";
import { sample } from "../../../fixtures/product";
import { AgentGlyph } from "../agent-icons";
import { Action, Pending } from "../page-parts";
import { ControlPlaceholder, TextBar } from "../placeholders";

/**
 * The New branch dialog's top row: the branch control, which names the start
 * branch and opens the Start from list, then "→ new branch {name}", then the
 * project.
 */

/**
 * What the top row draws:
 *
 * - `ready`: the start branch and the proposed name are known, with the
 *   Start from list open or not, and `control` the drawing that the branch
 *   control leads to, where the drawings have one.
 * - `reading`: the reads of the proposed name and of the start branches
 *   run, so the row is the waiting region.
 * - `search`: the Start from list is open while the read of a search runs,
 *   and `control` is the drawing that the branch control leads to.
 * - `failed`: the Start from list's read failed, and the list is open.
 */
export type TopState =
  | { kind: "ready"; open: boolean; control?: string }
  | { kind: "reading" }
  | { kind: "search"; control: string }
  | { kind: "failed" };

/** The text typed in the search of the Start from list during its read. */
const searchText = "sydney";

/**
 * The branch control: the branch glyph, the start branch in mono and the
 * chevron. Its name says what it picks, and it opens the Start from list.
 * Before a read names the start branch, it says Start from alone. `to` is
 * the drawing that a press leads to, where the drawings have one.
 */
function StartControl({ named, to }: { named: boolean; to?: string }) {
  return (
    <Action
      instance="new-branch-start"
      label={
        named
          ? newBranchCopy.control(agentBranch.from)
          : newBranchCopy.startFrom
      }
      tone="secondary"
      size="sm"
      singleLine
      block
      {...(to === undefined ? {} : { to })}
      content={
        <span className="fo-new-branch-control">
          <AgentGlyph name="branch" size={14} />
          {named ? <code>{agentBranch.from}</code> : newBranchCopy.startFrom}
          <AgentGlyph name="chevron" size={12} />
        </span>
      }
    />
  );
}

/** What the open Start from list holds: its rows, a search's read, or a failed read. */
type ListForm = "rows" | "search" | "failed";

/**
 * The Start from list's rows by its form: the shown branch, the default
 * branch and the other branches by their newest commit, the picked one
 * checked; during a search's read, the typed text in the search and one
 * placeholder row under it; or, after a failed read, the cause in the
 * list's header region and Try again as the list's one row, active while
 * the search keeps the focus, with no row checked.
 */
function listRows(form: ListForm) {
  switch (form) {
    case "rows":
      return {
        selected: startBranches[0]?.id ?? "",
        options: [],
        sections: [
          {
            title: newBranchCopy.startFrom,
            options: startBranches.map((branch) => ({
              id: branch.id,
              label: branch.name,
              detail: branch.detail,
            })),
          },
        ],
      };
    case "search":
      return {
        selected: "",
        options: [],
        query: searchText,
        waiting: newBranchCopy.reading,
      };
    case "failed":
      return {
        selected: "",
        options: [{ id: "retry", label: newBranchCopy.retry }],
        header: newBranchCopy.readFailed,
        active: "retry",
      };
  }
}

/**
 * The Start from list, open beneath the branch control in the package's
 * surface chrome, with its search field first.
 */
function StartFromList({ form }: { form: ListForm }) {
  return (
    <div className="fo-new-branch-list">
      <OptionsList
        moklyInstance="new-branch-start-from"
        label={newBranchCopy.startFrom}
        search={newBranchCopy.search}
        anchored
        {...listRows(form)}
      />
    </div>
  );
}

/** The open list's form by the row's state, or nothing while it is closed. */
function listForm(state: TopState): ListForm | undefined {
  switch (state.kind) {
    case "ready":
      return state.open ? "rows" : undefined;
    case "reading":
      return undefined;
    case "search":
      return "search";
    case "failed":
      return "failed";
  }
}

/**
 * The branch control by the row's state: its placeholder form, in its own
 * small box at the width the application gives it, while no read names the
 * start branch, and otherwise the control itself.
 */
function StartPlace({ state }: { state: TopState }) {
  if (state.kind === "reading")
    return <ControlPlaceholder size="sm" width={160} />;
  if (state.kind === "failed") return <StartControl named={false} />;
  return (
    <StartControl
      named
      {...(state.control === undefined ? {} : { to: state.control })}
    />
  );
}

/**
 * The dialog's top row: the branch control, the new branch, the project.
 * While the reads of the proposed name and of the start branches run, the
 * row is the waiting region: the branch control is a placeholder, the
 * proposed name a bar, and the project stays as text. The row has no text
 * place for the read's name, so screen readers alone hear it.
 */
export function TopRow({ state }: { state: TopState }) {
  const form = listForm(state);
  const row = (
    <div className="fo-new-branch-top">
      <h1 className="fo-sr-only">{newBranchCopy.title}</h1>
      <span className="fo-new-branch-start">
        <StartPlace state={state} />
        {form !== undefined && <StartFromList form={form} />}
      </span>
      <span className="fo-new-branch-name">
        <AgentGlyph name="arrow" size={14} />
        <span>
          {newBranchCopy.to}{" "}
          {state.kind === "reading" ? (
            <TextBar width="9em" />
          ) : (
            <code>{agentBranch.name}</code>
          )}
        </span>
      </span>
      <span className="fo-new-branch-project">{sample.project}</span>
    </div>
  );
  return state.kind === "reading" ? (
    <Pending label={newBranchCopy.reading} labelMode="screen-reader-only">
      {row}
    </Pending>
  ) : (
    row
  );
}
