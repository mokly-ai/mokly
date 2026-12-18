import { useCallback, useState } from "react";
import type { ReactNode } from "react";

import type { Project } from "../../api/types";
import { PendingName } from "../../components/pending-name";
import { Toggle } from "../../components/toggle";
import { updateProject } from "../../data/projects";
import { useSettings } from "../context";
import { alwaysSendable, useWrite } from "../write";
import type { Write } from "../write";

/** The sentence beneath the Automatic builds switch. */
const automaticLine =
  "Publish each push to the default branch and to pull requests.";

/** The sentence beneath the Branch builds switch. */
const branchLine = "Also publish each push to other branches.";

/**
 * One setting's layout, which the switch and its wait both draw: the switch's
 * row, then the sentence that says what it does.
 */
function BuildSettingLayout({
  control,
  line,
}: {
  control: ReactNode;
  line: string;
}) {
  return (
    <div className="fo-setting">
      {control}
      <p className="fo-copy">{line}</p>
    </div>
  );
}

/**
 * The two settings' layout, which the switches and their waits both draw:
 * Automatic builds, then Branch builds beneath it.
 */
export function ProjectBuildsLayout({
  automatic,
  branch,
}: {
  automatic: ReactNode;
  branch: ReactNode;
}) {
  return (
    <>
      <BuildSettingLayout control={automatic} line={automaticLine} />
      <BuildSettingLayout control={branch} line={branchLine} />
    </>
  );
}

/** Which setting one switch writes. */
type BuildField = "automaticBuilds" | "branchBuilds";

/**
 * One build switch. It writes its setting on its own, without the pane's
 * Save, and sends the project's current fields beside it, because the update
 * is a full one. Only an administrator changes it, and everyone else reads
 * where it stands.
 *
 * While its write runs, the switch shows the value the reader asked for,
 * disabled, with "Saving…" in its own row beside its label, because a switch
 * has no working word of its own; a screen reader hears the operation, and
 * nothing is inserted. A refusal is reported beside the switch.
 */
function BuildSwitch({
  project,
  write,
  field,
  label,
  operation,
  held = false,
  testID,
}: {
  project: Project;
  write: Write;
  field: BuildField;
  label: string;
  /** What a screen reader hears while the write runs. */
  operation: string;
  /** The switch waits at its stored value for a reason of the pane's own. */
  held?: boolean;
  testID: string;
}) {
  const stored = project[field];
  const [asked, setAsked] = useState(stored);
  const change = useCallback(
    (next: boolean) => {
      setAsked(next);
      void write.run(() =>
        updateProject(project.id, {
          name: project.name,
          slug: project.slug,
          visibility: project.visibility,
          requireApproval: project.requireApproval,
          version: project.version,
          ...(field === "automaticBuilds"
            ? { automaticBuilds: next }
            : { branchBuilds: next }),
        }),
      );
    },
    [project, write, field],
  );
  return (
    <>
      {write.around(
        <Toggle
          label={label}
          value={write.working ? asked : stored}
          disabled={!project.canAdmin || !write.sendable || held}
          working={write.working ? "Saving…" : undefined}
          onChange={change}
          testID={testID}
        />,
      )}
      {write.working && <PendingName label={operation} hidden />}
    </>
  );
}

/**
 * Whether pushes publish themselves: Automatic builds, then Branch builds
 * beneath it. Branch builds has effect only while Automatic builds is on, so
 * its switch waits at its stored value while the stored Automatic builds is
 * off or while the Automatic builds write runs. Automatic builds stays live
 * while the Branch builds write runs, as each write of the pane keeps its own
 * control.
 *
 * An older API can still send the project without Branch builds, and it
 * refuses an update that names the field, so the pane offers the switch only
 * when the project carries its value.
 */
export function ProjectBuilds({ project }: { project: Project }) {
  const { reload } = useSettings();
  const automatic = useWrite(reload, alwaysSendable);
  const branch = useWrite(reload, alwaysSendable);
  const automaticSwitch = (
    <BuildSwitch
      project={project}
      write={automatic}
      field="automaticBuilds"
      label="Automatic builds"
      operation="Saving automatic builds"
      testID="automatic-builds"
    />
  );
  if (typeof project.branchBuilds !== "boolean")
    return (
      <BuildSettingLayout control={automaticSwitch} line={automaticLine} />
    );
  return (
    <ProjectBuildsLayout
      automatic={automaticSwitch}
      branch={
        <BuildSwitch
          project={project}
          write={branch}
          field="branchBuilds"
          label="Branch builds"
          operation="Saving branch builds"
          held={!project.automaticBuilds || automatic.working}
          testID="branch-builds"
        />
      }
    />
  );
}
