import { Input } from "../../../entries/design/input.mockup";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import { sample } from "../../../fixtures/product";
import type { ScreenState } from "../../../fixtures/product-states";
import { causes, failureReference } from "../../../fixtures/product-states";
import { Action, Section } from "../page-parts";
import { ControlPlaceholder } from "../placeholders";

import { SettingsModal } from "./settings-modal";

/** The width in px of Delete project, which the reader's role decides. */
const deleteWidth = 123;

/** What deleting the project does, which the section and its question say. */
const consequence =
  "All publications in this project become unavailable. This cannot be undone.";

/**
 * The Project pane's last section: the consequence of deleting the project
 * and Delete project, in the danger frame, which asks the question in a modal
 * over the pane. While the settings scope loads, Delete project, which the
 * reader's role decides, waits as a placeholder in its own box.
 */
export function ProjectDanger({ waiting }: { waiting: boolean }) {
  return (
    <Section title="Delete project">
      <div className="fo-note fo-note-danger">
        <span className="fo-note-detail">{consequence}</span>
        <div>
          {waiting ? (
            <ControlPlaceholder size="md" width={deleteWidth} />
          ) : (
            <Action
              label="Delete project"
              tone="danger"
              size="md"
              to="product/settings/project/delete/empty"
            />
          )}
        </div>
      </div>
    </Section>
  );
}

/**
 * The delete question over the Project pane, confirmed by the project's own
 * name. Delete project sends nothing until the field holds that name. While
 * the write runs, Delete project carries the wait and Keep project waits
 * disabled. The field holds the project's own name, so a refused deletion is
 * never the reader's text being wrong: the cause belongs above the control
 * that made the write, and that control is the way back.
 */
export function DeleteProjectModal({ state }: { state: ScreenState }) {
  const pending = state === "loading";
  const actions = (
    <div className="review-inline">
      <Action
        label={
          pending
            ? "Deleting…"
            : state === "error"
              ? "Try again"
              : "Delete project"
        }
        tone="danger"
        size="md"
        disabled={state === "empty"}
        busy={pending ? "Deleting project" : undefined}
      />
      <Action
        label="Keep project"
        tone="quiet"
        size="md"
        to="product/settings/project"
        disabled={pending}
      />
    </div>
  );
  return (
    <SettingsModal
      title={"Delete " + sample.project + "?"}
      instance="project-delete"
    >
      <span className="fo-note-detail">{consequence}</span>
      <Input
        label={"Type " + sample.project + " to confirm"}
        name="delete-confirmation"
        type="text"
        value={state === "empty" ? "" : sample.project}
        disabled={pending}
      />
      {state === "error" ? (
        <WriteFailure
          moklyInstance="delete-project-failure"
          cause={causes.busy}
          reference={failureReference}
          control={actions}
        />
      ) : (
        actions
      )}
    </SettingsModal>
  );
}
