import { useCallback, useState } from "react";
import type { ReactNode } from "react";

import type { Project } from "../../api/types";
import { Action } from "../../components/action";
import { Field } from "../../components/field";
import { formFailure } from "../../components/form-failure";
import { Section } from "../../components/page-parts";
import { ControlPlaceholder } from "../../components/placeholders";
import { deleteProject } from "../../data/projects";
import { useSettings } from "../context";
import { SettingsModal } from "../modal";
import { useWrite } from "../write";

/** The width in px of Delete project, which the reader's role decides. */
const deleteWidth = 123;

/** What deleting the project does, which the section and its question say. */
const consequence =
  "All publications in this project become unavailable. This cannot be undone.";

/**
 * The Project pane's last section: the consequence of deleting the project
 * and Delete project, in the danger frame. `control` is Delete project, or its
 * placeholder while the settings scope loads.
 */
export function ProjectDangerLayout({ control }: { control: ReactNode }) {
  return (
    <Section title="Delete project">
      <div className="fo-note fo-note-danger">
        <span className="fo-note-detail">{consequence}</span>
        <div>{control}</div>
      </div>
    </Section>
  );
}

/** The section in the pane's wait, with Delete project as a placeholder. */
export function ProjectDangerWait() {
  return (
    <ProjectDangerLayout
      control={<ControlPlaceholder size="md" width={deleteWidth} />}
    />
  );
}

/**
 * The section for a reader who administers the project, whose Delete project
 * asks the question in a modal over the pane. Every other reader sees no
 * section, because the Project pane offers them no destructive action.
 */
export function ProjectDanger({ project }: { project: Project }) {
  const [asking, setAsking] = useState(false);
  const close = useCallback(() => setAsking(false), []);
  if (!project.canAdmin) return null;
  return (
    <>
      <ProjectDangerLayout
        control={
          <Action
            label="Delete project"
            tone="danger"
            size="md"
            onPress={() => setAsking(true)}
            testID="delete-project"
          />
        }
      />
      {asking && <DeleteProjectModal project={project} onClose={close} />}
    </>
  );
}

/**
 * The delete question, confirmed by the project's own name. Delete project
 * sends nothing until the field holds that name. What the reader types belongs
 * to the modal, not to the settings drafts, so declining forgets it. The
 * deletion cannot be taken back, and the typed name is the reader's answer, so
 * leaving settings afterwards asks nothing again.
 */
function DeleteProjectModal({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  const { leaveConfirmed } = useSettings();
  const [confirmation, setConfirmation] = useState("");
  const matches = confirmation.trim() === project.name;
  const deletion = useWrite(
    useCallback(() => leaveConfirmed("/"), [leaveConfirmed]),
    matches,
  );
  const remove = useCallback(
    () =>
      deletion.run(() =>
        deleteProject(project.id, {
          confirmationName: confirmation.trim(),
          version: project.version,
        }),
      ),
    [confirmation, project.id, project.version, deletion],
  );
  const failure = formFailure(deletion, {
    "validation-failed": "confirmationName",
  });
  return (
    <SettingsModal
      title={`Delete ${project.name}?`}
      onClose={onClose}
      dismissible={!deletion.working}
      testID="delete-project-modal"
    >
      <span className="fo-note-detail">{consequence}</span>
      <Field
        label={`Type ${project.name} to confirm`}
        name="delete-confirmation"
        type="text"
        value={confirmation}
        onChange={setConfirmation}
        disabled={deletion.working}
        error={failure.on("confirmationName")}
      />
      {failure.around(
        <div className="review-inline">
          <Action
            label={failure.label("Delete project", "Deleting…")}
            tone="danger"
            size="md"
            write={deletion}
            operation="Deleting project"
            onPress={() => void remove()}
            testID="confirm-delete-project"
          />
          <Action
            label="Keep project"
            tone="quiet"
            size="md"
            disabled={deletion.working}
            onPress={onClose}
          />
        </div>,
      )}
    </SettingsModal>
  );
}
