import { Segmented } from "../../../entries/design/segmented.mockup";
import { billing } from "../../../fixtures/product-states";
import {
  type Visibility,
  visibilityLines,
} from "../../../fixtures/project-visibility";
import { CheckoutUpgrade } from "../checkout-upgrade";
import type { UpgradePress } from "../checkout-upgrade";
import { setupUpgrade } from "../setup-destinations";
import type { SetupSurface } from "../setup-destinations";

/** The workspace's plan, which decides where the choice starts. */
export type Plan = "free" | "team";

/** Who reads the step: only an owner starts Checkout. */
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
  /** The owner's Upgrade after a press, in a drawing that shows one. */
  upgrade?: UpgradePress;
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
 * plan consequence follows it: the sentence and an owner's Upgrade, which
 * starts Checkout from the form that draws the choice, or for everyone else
 * the sentence and the one thing they can do. While the workspace is read, or
 * while Create project's write runs, the choice draws itself disabled at the
 * value it holds: the free plan's default while it waits, and what was sent
 * while it writes. Upgrade's own write holds only its control busy. `form` is
 * the setup form that draws the choice, which Checkout returns to, and `host`
 * is where that form runs.
 */
export function VisibilityChoice({
  setting,
  disabled = false,
  ...surface
}: {
  setting: VisibilitySetting;
  disabled?: boolean;
} & SetupSurface) {
  const { visibility, plan, role, upgrade } = setting;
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
            <CheckoutUpgrade
              instance="setup-upgrade"
              landing={setupUpgrade(surface)}
              press={upgrade}
              host={surface.host}
              size="sm"
            />
          ) : (
            <p className="fo-copy">{billing.copy.askOwner}</p>
          )}
        </div>
      )}
    </div>
  );
}
