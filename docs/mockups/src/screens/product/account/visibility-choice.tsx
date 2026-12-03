import { Segmented } from "../../../entries/design/segmented.mockup";
import type { Visibility } from "../../../fixtures/product-states";
import { billing, visibilityLines } from "../../../fixtures/product-states";
import { Action } from "../page-parts";
import { setupBilling } from "../setup-destinations";
import type { SetupForm } from "../setup-destinations";

/** The workspace's plan, which decides where the choice starts. */
export type Plan = "free" | "team";

/** Who reads the step: only an owner opens Billing. */
export type SetupRole = "owner" | "member";

/** The visibilities, in the order the choice offers them. */
const options = [
  { label: "Public", value: "public" },
  { label: "Private", value: "private" },
] satisfies { label: string; value: Visibility }[];

/** What a setup form's choice holds, on which plan and for which reader. */
export interface VisibilitySetting {
  visibility: Visibility;
  plan: Plan;
  role: SetupRole;
}

/** The plan's default: private on Team, public on Free. */
export function planDefault(plan: Plan): Visibility {
  return plan === "team" ? "private" : "public";
}

/**
 * The account steps' workspace: new, so on the free plan, read by the owner
 * who created it, with the choice at the plan's default.
 */
export const freeDefault: VisibilitySetting = {
  visibility: planDefault("free"),
  plan: "free",
  role: "owner",
};

/** The same owner after choosing Private, which is on Team. */
export const ownerChosePrivate: VisibilitySetting = {
  ...freeDefault,
  visibility: "private",
};

/** Whether the plan keeps Create project disabled for this choice. */
export function planGates(plan: Plan, visibility: Visibility): boolean {
  return plan === "free" && visibility === "private";
}

/**
 * Who can open the new project's publications, chosen above Create project
 * on the repository step and on the CLI form alike. The choice starts at the
 * plan's default, and the line under it says who can open the publications,
 * in the visibility modal's words. Private is on Team, so on the free plan the
 * plan consequence follows it, as its composition draws it everywhere: the
 * sentence and an owner's Open billing, which opens the Billing pane over the
 * form that draws the choice, or for everyone else the sentence and the one
 * thing they can do. While the workspace is read, or while Create project's
 * write runs, the choice draws itself disabled at the value it holds: the free
 * plan's default while it waits, and what was sent while it writes.
 */
export function VisibilityChoice({
  setting,
  form,
  disabled = false,
}: {
  setting: VisibilitySetting;
  /** The setup form that draws the choice, which Billing opens over. */
  form: SetupForm;
  disabled?: boolean;
}) {
  const { visibility, plan, role } = setting;
  return (
    <div className="fo-account-selector">
      <Segmented
        moklyInstance="project-visibility"
        label="Visibility"
        field
        helper={visibilityLines[visibility]}
        value={visibility}
        options={options}
        {...(disabled ? { disabled: true } : {})}
      />
      {planGates(plan, visibility) && (
        <div className="review-inline">
          <p className="fo-copy">{billing.copy.privateVisibility}</p>
          {role === "owner" ? (
            <Action label="Open billing" to={setupBilling(form)} size="sm" />
          ) : (
            <p className="fo-copy">{billing.copy.askOwner}</p>
          )}
        </div>
      )}
    </div>
  );
}
