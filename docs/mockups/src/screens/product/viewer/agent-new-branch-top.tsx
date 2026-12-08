import { OptionsList } from "../../../entries/design/options-list.mockup";
import { newBranchCopy } from "../../../fixtures/agent-copy";
import { agentBranch, startBranches } from "../../../fixtures/agent-session";
import { sample } from "../../../fixtures/product";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

/**
 * The New branch dialog's top row: the branch control, which names the start
 * branch and opens the Start from list, then "→ new branch {name}", then the
 * project.
 */

/**
 * The branch control: the branch glyph, the start branch in mono and the
 * chevron. Its name says what it picks, and it opens the Start from list.
 * `to` is the drawing that a press leads to, where the drawings have one.
 */
function StartControl({ to }: { to?: string }) {
  return (
    <Action
      instance="new-branch-start"
      label={newBranchCopy.control(agentBranch.from)}
      tone="secondary"
      size="sm"
      singleLine
      block
      {...(to === undefined ? {} : { to })}
      content={
        <span className="fo-new-branch-control">
          <AgentGlyph name="branch" size={14} />
          <code>{agentBranch.from}</code>
          <AgentGlyph name="chevron" size={12} />
        </span>
      }
    />
  );
}

/**
 * The Start from list, open beneath the branch control in the package's
 * surface chrome: its search field, then the shown branch, the default
 * branch and the other branches by their newest commit, the picked one
 * checked.
 */
function StartFromList() {
  return (
    <div className="fo-new-branch-list">
      <OptionsList
        moklyInstance="new-branch-start-from"
        label={newBranchCopy.startFrom}
        selected={startBranches[0]?.id ?? ""}
        options={[]}
        search={newBranchCopy.search}
        sections={[
          {
            title: newBranchCopy.startFrom,
            options: startBranches.map((branch) => ({
              id: branch.id,
              label: branch.name,
              detail: branch.detail,
            })),
          },
        ]}
        anchored
      />
    </div>
  );
}

/**
 * The dialog's top row: the branch control, the new branch, the project.
 * `open` shows the Start from list, and `control` is the drawing that the
 * branch control leads to.
 */
export function TopRow({ open, control }: { open: boolean; control?: string }) {
  return (
    <div className="fo-new-branch-top">
      <h1 className="fo-sr-only">{newBranchCopy.title}</h1>
      <span className="fo-new-branch-start">
        <StartControl {...(control === undefined ? {} : { to: control })} />
        {open && <StartFromList />}
      </span>
      <span className="fo-new-branch-name">
        <AgentGlyph name="arrow" size={14} />
        <span>
          {newBranchCopy.to} <code>{agentBranch.name}</code>
        </span>
      </span>
      <span className="fo-new-branch-project">{sample.project}</span>
    </div>
  );
}
