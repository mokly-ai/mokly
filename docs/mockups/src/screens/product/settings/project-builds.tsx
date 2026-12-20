import type { ReactNode } from "react";

import { Switch } from "../../../entries/design/switch.mockup";
import { PendingName } from "../placeholders";

/** Which of the two switches has its own write running. */
export type BuildsSaving = "automatic" | "branch";

/**
 * One switch of the project's build settings: the switch's row, the hidden
 * name of its write while it runs, then the sentence that says what it does.
 */
function BuildSetting({
  control,
  saving,
  line,
}: {
  control: ReactNode;
  /** The name a screen reader hears while the switch's own write runs. */
  saving?: string;
  line: string;
}) {
  return (
    <div className="fo-setting">
      {control}
      {saving !== undefined && <PendingName label={saving} hidden />}
      <p className="fo-copy">{line}</p>
    </div>
  );
}

/**
 * Whether pushes publish themselves: Automatic builds, then Branch builds
 * beneath it. Each switch writes its setting on its own, without the pane's
 * Save, so it stays live while the pane saves a name: two writes in one pane
 * each keep their own control. A project that cannot build has no switch to
 * offer, so one sentence stands where they would be.
 *
 * Branch builds has effect only while Automatic builds is on, so it is
 * disabled at its stored value while Automatic builds is off or while the
 * Automatic builds write runs.
 *
 * While its own write runs, a switch shows the value the reader asked for,
 * disabled, with "Saving…" in its own row beside its label, because a switch
 * has no working word of its own; a screen reader hears the operation, and
 * nothing is inserted. While the read that decides their values runs, the
 * labels stay and each switch waits as a placeholder in its own box.
 */
export function ProjectBuilds({
  available,
  automatic = true,
  saving,
  waiting = false,
}: {
  available: boolean;
  /** The stored Automatic builds value. */
  automatic?: boolean;
  /**
   * The switch whose own write is running: the reader turned Automatic builds
   * off, or turned Branch builds on.
   */
  saving?: BuildsSaving;
  /** The read that decides the switches' values is running. */
  waiting?: boolean;
}) {
  if (!available)
    return <p className="fo-copy">This project publishes from CI.</p>;
  const automaticValue = saving === "automatic" ? !automatic : automatic;
  return (
    <>
      <BuildSetting
        control={
          <Switch
            moklyInstance="project-automatic-builds"
            label="Automatic builds"
            {...(waiting
              ? { value: false, waiting: true }
              : saving === "automatic"
                ? { value: automaticValue, working: "Saving…" }
                : { value: automaticValue })}
          />
        }
        saving={saving === "automatic" ? "Saving automatic builds" : undefined}
        line="Publish each push to the default branch and to pull requests."
      />
      <BuildSetting
        control={
          <Switch
            moklyInstance="project-branch-builds"
            label="Branch builds"
            {...(waiting
              ? { value: false, waiting: true }
              : saving === "branch"
                ? { value: true, working: "Saving…" }
                : {
                    value: false,
                    disabled: !automatic || saving === "automatic",
                  })}
          />
        }
        saving={saving === "branch" ? "Saving branch builds" : undefined}
        line="Also publish each push to other branches."
      />
    </>
  );
}
