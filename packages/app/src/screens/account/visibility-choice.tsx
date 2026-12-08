import { privateProjectsOnTeam } from "../../api/form-error";
import { visibilityLines } from "../../api/labels";
import type { Plan, Visibility, Workspace } from "../../api/types";
import { Choice } from "../../components/controls";
import { PlanConsequence } from "../../components/plan-consequence";
import { useAddressPathname, useAddressSearch } from "../../navigation/address";
import { openSettingsOver } from "../../settings/dialog-opening";

/** The visibilities, in the order the choice offers them. */
const options = [
  { label: "Public", value: "public" },
  { label: "Private", value: "private" },
] as const satisfies readonly { label: string; value: Visibility }[];

/** The plan's default: private on Team, public on Free. */
export function planDefault(plan: Plan): Visibility {
  return plan === "team" ? "private" : "public";
}

/** Whether the plan keeps Create project disabled: Private is on Team. */
export function planGates(plan: Plan, visibility: Visibility): boolean {
  return plan === "free" && visibility === "private";
}

/** What the choice draws: the form's own, or its waiting form. */
type VisibilityChoiceProps =
  | {
      value: Visibility;
      onChange: (next: Visibility) => void;
      workspace: Workspace;
      /** While Create project's write runs, the choice holds what was sent. */
      disabled: boolean;
      /**
       * The title of the form that draws the choice, which names the form in
       * the way back from the Billing pane that Open billing opens over it.
       */
      formTitle: string;
      waiting?: false;
    }
  | {
      /**
       * The waiting form while a read of the form runs: the choice, whose
       * labels are known, disabled at the value the form will hold, which is
       * the free plan's Public until the workspace is read.
       */
      waiting: true;
      value: Visibility;
    };

/**
 * Who can open the new project's publications, chosen above Create project on
 * the repository step and on the CLI form alike. The choice starts at the
 * plan's default, and the line under it says who can open the publications,
 * in the visibility modal's words. Private is on Team, so on the free plan the
 * plan consequence follows it, and the form keeps Create project disabled.
 */
export function VisibilityChoice(props: VisibilityChoiceProps) {
  return (
    <div className="fo-account-selector">
      <Choice
        label="Visibility"
        field
        hint={visibilityLines[props.value]}
        value={props.value}
        options={options}
        onChange={props.waiting ? () => undefined : props.onChange}
        disabled={props.waiting || props.disabled}
      />
      {!props.waiting && planGates(props.workspace.plan, props.value) && (
        <PrivateOnTeam
          canUpgrade={props.workspace.role === "owner"}
          formTitle={props.formTitle}
        />
      )}
    </div>
  );
}

/**
 * The plan consequence of Private on the free plan. An owner's Open billing
 * opens the Billing pane of the settings dialog over this form, which keeps
 * the reader's answers beneath it, as the repository field's manage link
 * opens the GitHub accounts pane, and names the form by its title for the
 * pane's way back; everyone else is asked to find an owner.
 */
function PrivateOnTeam({
  canUpgrade,
  formTitle,
}: {
  canUpgrade: boolean;
  formTitle: string;
}) {
  const pathname = useAddressPathname();
  const search = useAddressSearch();
  return (
    <PlanConsequence
      sentence={privateProjectsOnTeam}
      canUpgrade={canUpgrade}
      onOpenBilling={() =>
        openSettingsOver("billing", { pathname, search, title: formTitle })
      }
      testID="open-billing"
    />
  );
}
