import type { ProductSituation } from "../product-situation";

/** The repository step, which the CLI form is a situation of. */
export const repositoryStep = "product/account/choose-repository";

/**
 * The private choice of one setup form, declared once for both forms:
 * Private chosen on the free plan by an owner, whose Upgrade starts Stripe's
 * Checkout, with that write while it runs and after Mokly refused it, by a
 * member, who is told to ask an owner, and the form on Team, whose choice
 * starts at Private. The plan keeps Create project disabled on the free plan.
 * Each form's page already draws five, so the choice owns a folder beside it.
 * The repository step is the screen itself, and the CLI form is one of its
 * situations, which the CLI form's choice names as its parent.
 */
export function privateChoice<const Form extends string>(form: Form) {
  const path = `${form}/private` as const;
  return [
    {
      path,
      family: "account",
      screen: "choose-repository",
      name: "private",
      ...(form === repositoryStep ? {} : { parent: form }),
      states: ["default"],
      gated: "Create project",
    },
    // Upgrade's write, which leaves for Stripe and holds its control busy.
    {
      path: `${path}/opening`,
      family: "account",
      screen: "choose-repository",
      name: "opening",
      parent: path,
      states: ["default"],
      pending: true,
    },
    {
      path: `${path}/refused`,
      family: "account",
      screen: "choose-repository",
      name: "refused",
      parent: path,
      states: ["default"],
      gated: "Create project",
    },
    {
      path: `${path}/member`,
      family: "account",
      screen: "choose-repository",
      name: "member",
      parent: path,
      states: ["default"],
      gated: "Create project",
    },
    {
      path: `${path}/team`,
      family: "account",
      screen: "choose-repository",
      name: "team",
      parent: path,
      states: ["default"],
    },
  ] as const satisfies readonly ProductSituation[];
}

/**
 * The drawings of the Visibility choice that both forms share, drawn on the
 * repository step only: Upgrade refused because the deployment has no
 * billing, a notice with no retry above Upgrade, which waits disabled because
 * no press can succeed, and the choice in the desktop app's window, whose
 * Upgrade opens Checkout in the browser. The choice's page already draws
 * five, so the notice and the window are each a screen beside it, in its
 * folder. The window stays on the form, so its Upgrade leads to the window's
 * own variant once the plan reads Team. The CLI form's folder holds its
 * private choice as a module beside the form, so it has no folder for screens
 * beside that choice.
 */
export const privateChoiceBeside = [
  {
    path: "product/account/choose-repository/private/opens-soon",
    family: "account",
    screen: "choose-repository",
    name: "opens-soon",
    parent: "product/account/choose-repository/private",
    sibling: true,
    states: ["default"],
    gated: "Create project",
    unavailable: "Upgrade",
  },
  {
    path: "product/account/choose-repository/private/desktop",
    family: "account",
    screen: "choose-repository",
    name: "desktop",
    parent: "product/account/choose-repository/private",
    sibling: true,
    states: ["default"],
    gated: "Create project",
  },
  // The window after it read the plan again on focus: Team, with Private
  // still chosen and Create project enabled.
  {
    path: "product/account/choose-repository/private/desktop/team",
    family: "account",
    screen: "choose-repository",
    name: "team",
    parent: "product/account/choose-repository/private/desktop",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
